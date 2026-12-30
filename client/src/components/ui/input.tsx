import * as React from 'react';
import { cn } from '@/lib/utils';

export function Input({
  className,
  type = 'text',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'border-input text-foreground focus-visible:border-ring focus-visible:ring-ring/20 flex h-9 w-full rounded-md border bg-white px-3 py-1.5 text-sm shadow-2xs transition-colors outline-none placeholder:text-slate-400 focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-950 dark:placeholder:text-neutral-500',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'border-input text-foreground focus-visible:border-ring focus-visible:ring-ring/20 flex min-h-24 w-full rounded-md border bg-white px-3 py-2 text-sm shadow-2xs transition-colors outline-none placeholder:text-slate-400 focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-950 dark:placeholder:text-neutral-500',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'border-input text-foreground focus-visible:border-ring focus-visible:ring-ring/20 flex h-9 rounded-md border bg-white px-2.5 py-1.5 text-sm shadow-2xs transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-950',
        className,
      )}
      {...props}
    />
  );
}
