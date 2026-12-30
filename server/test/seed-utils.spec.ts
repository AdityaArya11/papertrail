import { DEFAULT_REFERENCE_DATE, SERVICE_TARGET_WORKING_DAYS } from '@papertrail/shared';
import extraOrders from '../prisma/data/extra-orders.json';
import rawOrders from '../prisma/data/sample-orders.json';
import { prepareSeedOrders } from '../prisma/seed-utils';

describe('prepareSeedOrders', () => {
  it('imports all 12 sample orders and preserves exact references', () => {
    const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);

    expect(prepared).toHaveLength(12);
    expect(prepared.map((item) => item.orderData.reference)).toEqual([
      'PT-1001',
      'PT-1002',
      'PT-1003',
      'PT-1004',
      'PT-1005',
      'PT-1006',
      'PT-1007',
      'PT-1008',
      'PT-1009',
      'PT-1010',
      'PT-1011',
      'PT-1012',
    ]);
  });

  it('trims and lowercases Mei Tanaka email while recording normalization metadata', () => {
    const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);
    const pt1003 = prepared.find((item) => item.orderData.reference === 'PT-1003');

    expect(pt1003).toBeDefined();
    expect(pt1003?.orderData.customerName).toBe('Mei Tanaka');
    expect(pt1003?.orderData.email).toBe('mei.tanaka@example.com');
    expect(pt1003?.emailWasNormalized).toBe(true);
    expect(pt1003?.eventMetadata.emailNormalizedFrom).toBe('Mei.Tanaka@Example.com ');
  });

  it('preserves distinct orders PT-1007 and PT-1008 with identical details', () => {
    const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);
    const pt1007 = prepared.find((item) => item.orderData.reference === 'PT-1007');
    const pt1008 = prepared.find((item) => item.orderData.reference === 'PT-1008');

    expect(pt1007).toBeDefined();
    expect(pt1008).toBeDefined();
    expect(pt1007?.orderData.customerName).toBe('Priya Nair');
    expect(pt1008?.orderData.customerName).toBe('Priya Nair');
    expect(pt1007?.orderData.service).toBe('FINGERPRINT');
    expect(pt1008?.orderData.service).toBe('FINGERPRINT');
    expect(pt1007?.orderData.receivedOn.toISOString()).toBe('2027-01-08T00:00:00.000Z');
    expect(pt1008?.orderData.receivedOn.toISOString()).toBe('2027-01-08T00:00:00.000Z');
  });

  it('preserves PT-1009 with null holdReason and flags MISSING_HOLD_REASON', () => {
    const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);
    const pt1009 = prepared.find((item) => item.orderData.reference === 'PT-1009');

    expect(pt1009).toBeDefined();
    expect(pt1009?.orderData.stage).toBe('ON_HOLD');
    expect(pt1009?.orderData.heldFrom).toBe('DOCS_CHECKED');
    expect(pt1009?.orderData.holdReason).toBeNull();
    expect(pt1009?.dataQualityIssues).toEqual(['MISSING_HOLD_REASON']);
    expect(pt1009?.eventMetadata.dataQualityIssues).toEqual(['MISSING_HOLD_REASON']);
    expect(pt1009?.eventMetadata.importedAtReferenceDate).toBe(DEFAULT_REFERENCE_DATE);
  });

  it('does not flag PT-1004 because its holdReason is present', () => {
    const prepared = prepareSeedOrders(rawOrders, DEFAULT_REFERENCE_DATE);
    const pt1004 = prepared.find((item) => item.orderData.reference === 'PT-1004');

    expect(pt1004?.orderData.holdReason).toBe('Passport scan unreadable');
    expect(pt1004?.dataQualityIssues).toEqual([]);
    expect(pt1004?.eventMetadata.dataQualityIssues).toBeUndefined();
  });

  it('uses the required service target working days', () => {
    expect(SERVICE_TARGET_WORKING_DAYS).toEqual({
      POLICE_CERT: 10,
      APOSTILLE: 7,
      FINGERPRINT: 3,
    });
  });

  it('rejects duplicate order references', () => {
    const first = rawOrders[0];
    expect(() => prepareSeedOrders([first, first], DEFAULT_REFERENCE_DATE)).toThrow(
      /Duplicate order reference/,
    );
  });

  it('validates extended extra-orders dataset alongside the 12 core sample orders', () => {
    const combined = prepareSeedOrders([...rawOrders, ...extraOrders], DEFAULT_REFERENCE_DATE);
    expect(combined).toHaveLength(24);

    const eligible = combined.filter(
      (item) => item.orderData.stage !== 'DELIVERED' && item.orderData.stage !== 'ON_HOLD',
    );
    expect(eligible).toHaveLength(19);
    expect(eligible.length).toBeGreaterThan(10);
  });

  it('rejects ON_HOLD orders missing heldFrom', () => {
    expect(() =>
      prepareSeedOrders(
        [
          {
            reference: 'PT-9999',
            customerName: 'Test User',
            email: 'test@example.com',
            service: 'APOSTILLE',
            receivedOn: '2027-01-01',
            stage: 'ON_HOLD',
            stageSince: '2027-01-02',
            neededBy: null,
            heldFrom: null,
            holdReason: 'Missing doc',
          },
        ],
        DEFAULT_REFERENCE_DATE,
      ),
    ).toThrow(/heldFrom/);
  });
});
