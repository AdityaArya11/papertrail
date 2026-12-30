import { type OrderDetailDto, type OrderStage } from '@papertrail/shared';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { STAGE_LABELS } from '@/lib/labels';

export type WorkflowActionType = 'advance' | 'hold' | 'resume';

interface WorkflowActionDialogProps {
  action: WorkflowActionType | null;
  order: OrderDetailDto;
  submitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onConfirm: (payload: {
    action: WorkflowActionType;
    actorName: string;
    reason?: string;
  }) => Promise<void>;
}

function getActionTitle(action: WorkflowActionType): string {
  switch (action) {
    case 'advance':
      return 'Advance Order Stage';
    case 'hold':
      return 'Put Order On Hold';
    case 'resume':
      return 'Resume Order From Hold';
  }
}

function getTargetStage(action: WorkflowActionType, order: OrderDetailDto): OrderStage | null {
  if (action === 'advance') return order.allowedActions.nextStage;
  if (action === 'hold') return 'ON_HOLD';
  if (action === 'resume') return order.heldFrom;
  return null;
}

export function WorkflowActionDialog({
  action,
  order,
  submitting,
  submitError,
  onClose,
  onConfirm,
}: WorkflowActionDialogProps) {
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [actorName, setActorName] = useState('');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (action) {
      setStep('form');
      setActorName('');
      setReason('');
      setValidationError(null);
    }
  }, [action]);

  if (!action) return null;

  const targetStage = getTargetStage(action, order);

  const handleContinue = (event: FormEvent) => {
    event.preventDefault();
    const trimmedActor = actorName.trim();
    const trimmedReason = reason.trim();

    if (trimmedActor.length === 0) {
      setValidationError('Please enter your operator name before continuing.');
      return;
    }

    if (action === 'hold' && trimmedReason.length === 0) {
      setValidationError('A hold reason is required when putting an order on hold.');
      return;
    }

    setValidationError(null);
    setStep('confirm');
  };

  const handleSubmitConfirm = async () => {
    await onConfirm({
      action,
      actorName: actorName.trim(),
      ...(action === 'hold' ? { reason: reason.trim() } : {}),
    });
  };

  return (
    <Dialog
      open={action !== null}
      onClose={onClose}
      disableClose={submitting}
      title={getActionTitle(action)}
      description={
        step === 'form'
          ? `Order ${order.reference} — enter details to continue.`
          : `Review and confirm this transition for ${order.reference}.`
      }
    >
      {step === 'form' ? (
        <form onSubmit={handleContinue} className="space-y-4">
          <div className="flex items-center gap-2 rounded-md border bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-neutral-900 dark:text-neutral-200">
            <span className="font-medium">{STAGE_LABELS[order.stage]}</span>
            <ArrowRight className="size-3.5 text-slate-400 dark:text-neutral-500" />
            <span className="font-semibold text-slate-900 dark:text-white">
              {targetStage ? STAGE_LABELS[targetStage] : '—'}
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="operator-name"
              className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
            >
              Operator Name <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <Input
              id="operator-name"
              value={actorName}
              onChange={(event) => setActorName(event.target.value)}
              placeholder="e.g. Jordan Patel"
              autoComplete="name"
              autoFocus
            />
          </div>

          {action === 'hold' ? (
            <div className="space-y-1.5">
              <label
                htmlFor="hold-reason"
                className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
              >
                Hold Reason <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <Textarea
                id="hold-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Explain clearly why this order is being placed on hold..."
              />
            </div>
          ) : null}

          {validationError ? (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>{validationError}</span>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Review &amp; Confirm</Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2.5 rounded-md border bg-slate-50 p-4 text-sm dark:bg-neutral-900">
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-neutral-400">Order</span>
              <span className="font-medium text-slate-900 dark:text-neutral-100">
                {order.reference}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-neutral-400">Transition</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-neutral-100">
                {STAGE_LABELS[order.stage]}
                <ArrowRight className="size-3.5 text-slate-400 dark:text-neutral-500" />
                {targetStage ? STAGE_LABELS[targetStage] : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-500 dark:text-neutral-400">Operator</span>
              <span className="font-medium text-slate-900 dark:text-neutral-100">
                {actorName.trim()}
              </span>
            </div>
            {action === 'hold' ? (
              <div className="border-t pt-2.5">
                <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                  Hold Reason
                </p>
                <p className="mt-1 text-sm text-slate-900 dark:text-neutral-100">{reason.trim()}</p>
              </div>
            ) : null}
          </div>

          <p className="text-xs text-slate-500 dark:text-neutral-400">
            This update will only be shown as completed after confirmation from the server and will
            be recorded permanently in the order audit history.
          </p>

          {submitError ? (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setStep('form')} disabled={submitting}>
              Back
            </Button>
            <Button
              variant={action === 'hold' ? 'warning' : 'default'}
              onClick={() => void handleSubmitConfirm()}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Submitting...
                </>
              ) : action === 'advance' ? (
                'Confirm Advance'
              ) : action === 'hold' ? (
                'Confirm Hold'
              ) : (
                'Confirm Resume'
              )}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
