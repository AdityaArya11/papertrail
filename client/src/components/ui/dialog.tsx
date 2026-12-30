import { X } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { Button } from './button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  disableClose?: boolean;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  disableClose = false,
}: DialogProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disableClose) {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, disableClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 dark:bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !disableClose) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border bg-white shadow-lg dark:bg-neutral-950">
        <div className="flex items-start justify-between gap-4 border-b px-6 py-4">
          <div className="space-y-1">
            <h2
              id="dialog-title"
              className="text-base font-semibold text-slate-900 dark:text-neutral-100"
            >
              {title}
            </h2>
            {description ? <p className="text-muted-foreground text-sm">{description}</p> : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={disableClose}
            aria-label="Close dialog"
          >
            <X className="size-4" />
          </Button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
