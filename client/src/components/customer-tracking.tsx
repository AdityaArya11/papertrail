import { type CustomerTrackingResponseDto } from '@papertrail/shared';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  FilePlus2,
  FileText,
  Loader2,
  Pause,
  Search,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, lookupCustomerTracking } from '@/lib/api';
import { formatIsoDate } from '@/lib/labels';
import { cn } from '@/lib/utils';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function CustomerTracking() {
  const [searchParams] = useSearchParams();
  const [reference, setReference] = useState(() => searchParams.get('ref') ?? '');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CustomerTrackingResponseDto | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLookupError(null);

    const trimmedReference = reference.trim();
    const trimmedEmail = email.trim();

    if (trimmedReference.length === 0) {
      setFormError('Please enter your order reference number.');
      return;
    }

    if (trimmedEmail.length === 0 || !EMAIL_PATTERN.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const tracking = await lookupCustomerTracking({
        reference: trimmedReference,
        email: trimmedEmail,
      });
      setResult(tracking);
    } catch (error) {
      setResult(null);
      setLookupError(
        error instanceof ApiError
          ? error.message
          : 'Unable to check your order status right now. Please try again shortly.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setLookupError(null);
    setFormError(null);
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
            <Link to="/request" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
              <FilePlus2 className="size-3.5" />
              Request Document
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        <div className="space-y-1.5 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-neutral-100">
            Track Your Document Order
          </h1>
          <p className="text-sm text-slate-600 sm:text-base dark:text-neutral-400">
            Enter your order reference and email address to view your latest status.
          </p>
        </div>

        {/* Lookup Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Find Your Order</CardTitle>
            <CardDescription>
              Both your order reference and the email address used on your order are required.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="tracking-reference"
                    className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
                  >
                    Order Reference <span className="text-red-600 dark:text-red-400">*</span>
                  </label>
                  <Input
                    id="tracking-reference"
                    name="reference"
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="e.g. PT-1001"
                    autoComplete="off"
                    required
                    aria-invalid={formError !== null && reference.trim().length === 0}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="tracking-email"
                    className="block text-sm font-medium text-slate-800 dark:text-neutral-200"
                  >
                    Email Address <span className="text-red-600 dark:text-red-400">*</span>
                  </label>
                  <Input
                    id="tracking-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                    aria-invalid={formError !== null && !EMAIL_PATTERN.test(email.trim())}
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

              {lookupError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Checking status...
                    </>
                  ) : (
                    <>
                      <Search className="size-4" />
                      Track Order
                    </>
                  )}
                </Button>
                {result ? (
                  <Button variant="outline" onClick={handleReset} disabled={submitting}>
                    Check Another Order
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Safe Customer Status Result */}
        {result ? (
          <section aria-live="polite" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-neutral-400">
                      {result.serviceName}
                    </p>
                    <CardTitle className="text-xl text-slate-900 dark:text-neutral-100">
                      {result.reference}
                    </CardTitle>
                  </div>
                  <Badge
                    variant={
                      result.isOnHold
                        ? 'onHold'
                        : result.status === 'DELIVERED'
                          ? 'completed'
                          : 'default'
                    }
                    className="w-fit"
                  >
                    {result.isOnHold
                      ? 'Additional Attention Needed'
                      : result.status === 'DELIVERED'
                        ? 'Delivered'
                        : 'In Progress'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Status Banner */}
                <div
                  className={cn(
                    'rounded-lg border px-4 py-3.5 text-sm',
                    result.isOnHold
                      ? 'border-orange-200 bg-orange-50 text-orange-950 dark:border-orange-800/70 dark:bg-orange-950/50 dark:text-orange-200'
                      : result.status === 'DELIVERED'
                        ? 'border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-200'
                        : 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200',
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    {result.isOnHold ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-orange-700 dark:text-orange-400" />
                    ) : result.status === 'DELIVERED' ? (
                      <Check className="mt-0.5 size-4 shrink-0 text-sky-700 dark:text-sky-400" />
                    ) : null}
                    <div className="space-y-1">
                      <p className="font-medium">{result.statusMessage}</p>
                      <p className="text-xs opacity-90">{result.nextStepMessage}</p>
                    </div>
                  </div>
                </div>

                {/* Dates Summary */}
                <dl className="grid gap-4 rounded-lg border bg-slate-50/70 p-4 text-sm sm:grid-cols-2 dark:bg-neutral-900/60">
                  <div>
                    <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                      Order Received
                    </dt>
                    <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                      {formatIsoDate(result.receivedOn)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                      {result.status === 'DELIVERED'
                        ? 'Target Completion Date'
                        : 'Estimated Completion Date'}
                    </dt>
                    <dd className="mt-1 font-medium text-slate-900 tabular-nums dark:text-neutral-100">
                      {formatIsoDate(result.estimatedCompletionDate)}
                    </dd>
                  </div>
                </dl>

                {/* Five-Stage Progress Timeline */}
                <div className="space-y-3">
                  <h3 className="text-xs font-medium tracking-wide text-slate-500 uppercase dark:text-neutral-400">
                    Order Progress
                  </h3>
                  <ol className="space-y-3 sm:grid sm:grid-cols-5 sm:gap-2 sm:space-y-0">
                    {result.progress.map((step, index) => (
                      <li
                        key={step.stage}
                        className={cn(
                          'flex items-center gap-3 rounded-lg border px-3 py-2.5 sm:flex-col sm:items-start sm:gap-2',
                          step.state === 'completed'
                            ? 'border-blue-200 bg-blue-50/60 text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-200'
                            : step.state === 'current'
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : step.state === 'paused'
                                ? 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-700/80 dark:bg-orange-950/60 dark:text-orange-200'
                                : 'border-slate-200 bg-white text-slate-500 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                            step.state === 'completed'
                              ? 'bg-blue-700 text-white dark:bg-blue-500'
                              : step.state === 'current'
                                ? 'bg-white text-blue-700'
                                : step.state === 'paused'
                                  ? 'bg-orange-200 text-orange-900 dark:bg-orange-800/70 dark:text-orange-100'
                                  : 'bg-slate-100 text-slate-500 dark:bg-neutral-800 dark:text-neutral-400',
                          )}
                          aria-hidden="true"
                        >
                          {step.state === 'completed' ? (
                            <Check className="size-3.5" />
                          ) : step.state === 'paused' ? (
                            <Pause className="size-3.5" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs leading-snug font-medium">{step.label}</p>
                          <p
                            className={cn(
                              'text-[11px]',
                              step.state === 'current' ? 'text-blue-100' : 'opacity-75',
                            )}
                          >
                            {step.state === 'completed'
                              ? 'Completed'
                              : step.state === 'current'
                                ? 'Current step'
                                : step.state === 'paused'
                                  ? 'On hold'
                                  : 'Pending'}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </CardContent>
            </Card>
          </section>
        ) : null}

        <p className="text-center text-xs text-slate-500 dark:text-neutral-400">
          Need a new document?{' '}
          <Link
            to="/request"
            className="font-medium text-blue-700 hover:underline dark:text-blue-400"
          >
            Submit a document request
          </Link>
          . Need assistance with an existing order? Contact PaperTrail support and reference your
          order number.
        </p>
      </main>
    </div>
  );
}
