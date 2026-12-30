import {
  type OrderTransitionResponseDto,
  SERVICE_CODES,
  SERVICE_TARGET_WORKING_DAYS,
  type ServiceCode,
} from '@papertrail/shared';
import { AlertCircle, Loader2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { ApiError, createOrder } from '@/lib/api';
import { appConfig } from '@/lib/config';
import { SERVICE_LABELS } from '@/lib/labels';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface CreateOrderDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (result: OrderTransitionResponseDto) => void;
  referenceDate?: string;
}

export function CreateOrderDialog({
  open,
  onClose,
  onCreated,
  referenceDate,
}: CreateOrderDialogProps) {
  const effectiveDate = referenceDate ?? appConfig.referenceDate;

  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [service, setService] = useState<ServiceCode>('POLICE_CERT');
  const [neededBy, setNeededBy] = useState('');
  const [actorName, setActorName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCustomerName('');
      setEmail('');
      setService('POLICE_CERT');
      setNeededBy('');
      setActorName('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = customerName.trim();
    const trimmedEmail = email.trim();
    const trimmedActor = actorName.trim();

    if (trimmedName.length === 0) {
      setError('Customer name is required.');
      return;
    }

    if (trimmedEmail.length === 0 || !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (neededBy && neededBy < effectiveDate) {
      setError(`Needed-by date cannot be earlier than ${effectiveDate}.`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await createOrder({
        customerName: trimmedName,
        email: trimmedEmail,
        service,
        neededBy: neededBy || null,
        ...(trimmedActor ? { actorName: trimmedActor } : {}),
      });
      onCreated(result);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to create the document request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New Document Request"
      description="Create a new order in the Received stage and log it in the audit trail."
      disableClose={submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="create-customer-name"
            className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
          >
            Customer Name <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <Input
            id="create-customer-name"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
            placeholder="e.g. Maya Lin"
            disabled={submitting}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-customer-email"
            className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
          >
            Customer Email <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <Input
            id="create-customer-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="customer@example.com"
            disabled={submitting}
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="create-service"
              className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
            >
              Document Service <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <Select
              id="create-service"
              value={service}
              onChange={(event) => setService(event.target.value as ServiceCode)}
              disabled={submitting}
              className="w-full"
            >
              {SERVICE_CODES.map((code) => (
                <option key={code} value={code}>
                  {SERVICE_LABELS[code]} ({SERVICE_TARGET_WORKING_DAYS[code]} wd)
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="create-needed-by"
              className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
            >
              Needed By <span className="text-xs font-normal text-slate-500">(optional)</span>
            </label>
            <Input
              id="create-needed-by"
              type="date"
              min={effectiveDate}
              value={neededBy}
              onChange={(event) => setNeededBy(event.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-actor-name"
            className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
          >
            Logged By <span className="text-xs font-normal text-slate-500">(optional)</span>
          </label>
          <Input
            id="create-actor-name"
            value={actorName}
            onChange={(event) => setActorName(event.target.value)}
            placeholder="e.g. Jordan Lee (defaults to Operations Intake)"
            disabled={submitting}
          />
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Creating...
              </>
            ) : (
              'Create Request'
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
