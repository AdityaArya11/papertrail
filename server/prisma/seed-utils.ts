import {
  type DataQualityIssue,
  type OrderEventMetadata,
  type OrderStage,
  type ServiceCode,
  normalizedEmailSchema,
  rawOrderImportSchema,
  referenceDateSchema,
} from '@papertrail/shared';

export interface PreparedSeedOrder {
  orderData: {
    reference: string;
    customerName: string;
    email: string;
    service: ServiceCode;
    receivedOn: Date;
    stage: OrderStage;
    stageSince: Date;
    neededBy: Date | null;
    heldFrom: OrderStage | null;
    holdReason: string | null;
  };
  eventMetadata: OrderEventMetadata;
  dataQualityIssues: DataQualityIssue[];
  emailWasNormalized: boolean;
}

export function isoDateToUtcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function prepareSeedOrders(
  rawInput: unknown,
  rawReferenceDate?: string,
): PreparedSeedOrder[] {
  const importedAtReferenceDate = referenceDateSchema.parse(rawReferenceDate);

  if (!Array.isArray(rawInput)) {
    throw new Error('Sample orders input must be an array');
  }

  const seenReferences = new Set<string>();

  return rawInput.map((item, index) => {
    const parsed = rawOrderImportSchema.safeParse(item);
    if (!parsed.success) {
      throw new Error(
        `Invalid sample order at index ${index}: ${parsed.error.issues
          .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
          .join('; ')}`,
      );
    }

    const raw = parsed.data;
    if (seenReferences.has(raw.reference)) {
      throw new Error(`Duplicate order reference in sample data: ${raw.reference}`);
    }
    seenReferences.add(raw.reference);

    const normalizedEmail = normalizedEmailSchema.parse(raw.email);
    const emailWasNormalized = normalizedEmail !== raw.email;

    const dataQualityIssues: DataQualityIssue[] = [];
    if (raw.stage === 'ON_HOLD' && (raw.holdReason === null || raw.holdReason.trim() === '')) {
      dataQualityIssues.push('MISSING_HOLD_REASON');
    }

    const eventMetadata: OrderEventMetadata = {
      source: 'legacy-import',
      importedAtReferenceDate,
      ...(emailWasNormalized ? { emailNormalizedFrom: raw.email } : {}),
      ...(dataQualityIssues.length > 0 ? { dataQualityIssues } : {}),
    };

    return {
      orderData: {
        reference: raw.reference,
        // Preserve original customer name verbatim
        customerName: raw.customerName,
        email: normalizedEmail,
        service: raw.service,
        receivedOn: isoDateToUtcDate(raw.receivedOn),
        stage: raw.stage,
        stageSince: isoDateToUtcDate(raw.stageSince),
        neededBy: raw.neededBy ? isoDateToUtcDate(raw.neededBy) : null,
        heldFrom: raw.heldFrom,
        // Never invent a missing hold reason
        holdReason: raw.holdReason,
      },
      eventMetadata,
      dataQualityIssues,
      emailWasNormalized,
    };
  });
}
