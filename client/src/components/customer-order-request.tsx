import {
  type CustomerOrderRequestReceiptDto,
  SERVICE_CODES,
  SERVICE_TARGET_WORKING_DAYS,
  type ServiceCode,
} from '@papertrail/shared';
import { AlertCircle, CheckCircle2, FilePlus2, FileText, Loader2, Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { ApiError, createCustomerOrderRequest } from '@/lib/api';
import { appConfig } from '@/lib/config';
import { formatIsoDate, SERVICE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function CustomerOrderRequest() {
  const [customerName, setCustomerName] = useState('');
  const [email, setEmail] = useState('');
  const [service, setService] = useState<ServiceCode>('POLICE_CERT');
  const [neededBy, setNeededBy] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<CustomerOrderRequestReceiptDto | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    const trimmedName = customerName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length === 0) {
      setFormError('Please enter your full name.');
      return;
    }

    if (trimmedEmail.length === 0 || !EMAIL_PATTERN.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    if (neededBy && neededBy < appConfig.referenceDate) {
      setFormError(`Please choose a needed-by date on or after ${appConfig.referenceDate}.`);
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const created = await createCustomerOrderRequest({
        customerName: trimmedName,
        email: trimmedEmail,
        service,
        neededBy: neededBy || null,
      });
      setReceipt(created);
    } catch (error) {
      setReceipt(null);
      setSubmitError(
        error instanceof ApiError
          ? error.message
          : 'Unable to submit your request right now. Please try again shortly.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartAnother = () => {
    setReceipt(null);
    setCustomerName('');
    setEmail('');
    setService('POLICE_CERT');
    setNeededBy('');
    setFormError(null);
    setSubmitError(null);
  };

  return (
    <div className="bg-background min-h-screen">
      {/* Standalone public header — intentionally no internal dashboard navigation */}
      <header className="border-b bg-white dark:bg-neutral-950">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2 text-slate-900 dark:text-neutral-100">
            <span className="flex size-8 items-center justify-center rounded-md bg-blue-700 text-white dark:bg-blue-600">
              <FileText className="size-4" />
            </span>
            <span className="text-base font-semibold tracking-tight">PaperTrail</span>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/tracking" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
              <Search className="size-3.5" />
              Track Order
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-neutral-100">
            Request a Document
          </h1>
          <p className="text-sm text-slate-600 sm:text-base dark:text-neutral-400">
            Submit a new order for a Police Certificate, Apostille, or Fingerprinting service.
          </p>
        </div>

        {receipt ? (
          <Card aria-live="polite">
            <CardHeader>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <CheckCircle2 className="size-5" />
                </span>
                <div className="space-y-1">
                  <CardTitle className="text-lg">Request Received</CardTitle>
                  <CardDescription>
                    Save your order reference below to check progress at any time.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-100">
                <p className="text-xs font-medium tracking-wide uppercase opacity-80">
                  Your Order Reference
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
                  {receipt.reference}
                </p>
                <p className="mt-2 text-sm">{receipt.statusMessage}</p>
                <p className="mt-1 text-xs opacity-90">{receipt.nextStepMessage}</p>
              </div>

              <dl className="grid gap-4 rounded-lg border bg-slate-50/70 p-4 text-sm sm:grid-cols-3 dark:bg-neutral-900/60">
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                    Service
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900 dark:text-neutral-100">
                    {receipt.serviceName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                    Received Date
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                    {formatIsoDate(receipt.receivedOn)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                    Estimated Completion
                  </dt>
                  <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                    {formatIsoDate(receipt.estimatedCompletionDate)}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/tracking?ref=${encodeURIComponent(receipt.reference)}`}
                  className={cn(buttonVariants({ variant: 'default' }))}
                >
                  <Search className="size-4" />
                  Track This Order
                </Link>
                <Button variant="outline" onClick={handleStartAnother}>
                  Submit Another Request
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Document Order Details</CardTitle>
              <CardDescription>
                We use your email address to verify your identity when you track your order.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="request-name"
                      className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
                    >
                      Full Name <span className="text-red-600 dark:text-red-400">*</span>
                    </label>
                    <Input
                      id="request-name"
                      name="customerName"
                      value={customerName}
                      onChange={(event) => setCustomerName(event.target.value)}
                      placeholder="e.g. Maya Lin"
                      autoComplete="name"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="request-email"
                      className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
                    >
                      Email Address <span className="text-red-600 dark:text-red-400">*</span>
                    </label>
                    <Input
                      id="request-email"
                      name="email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="request-service"
                      className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
                    >
                      Document Service <span className="text-red-600 dark:text-red-400">*</span>
                    </label>
                    <Select
                      id="request-service"
                      name="service"
                      value={service}
                      onChange={(event) => setService(event.target.value as ServiceCode)}
                      className="w-full"
                    >
                      {SERVICE_CODES.map((code) => (
                        <option key={code} value={code}>
                          {SERVICE_LABELS[code]} ({SERVICE_TARGET_WORKING_DAYS[code]} working days)
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="request-needed-by"
                      className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
                    >
                      Needed By{' '}
                      <span className="text-xs font-normal text-slate-500">(optional)</span>
                    </label>
                    <Input
                      id="request-needed-by"
                      name="neededBy"
                      type="date"
                      min={appConfig.referenceDate}
                      value={neededBy}
                      onChange={(event) => setNeededBy(event.target.value)}
                    />
                  </div>
                </div>

                {formError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                ) : null}

                {submitError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Submitting request...
                      </>
                    ) : (
                      <>
                        <FilePlus2 className="size-4" />
                        Submit Document Request
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <p className="text-center text-xs text-slate-500 dark:text-neutral-400">
          Already have an order reference?{' '}
          <Link
            to="/tracking"
            className="font-medium text-blue-700 hover:underline dark:text-blue-400"
          >
            Track your existing order
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
