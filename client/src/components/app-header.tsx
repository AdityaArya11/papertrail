import { Calendar, FileText, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { appConfig } from '@/lib/config';
import { formatIsoDate } from '@/lib/labels';
import { cn } from '@/lib/utils';

interface AppHeaderProps {
  referenceDate?: string;
}

export function AppHeader({ referenceDate }: AppHeaderProps) {
  const effectiveDate = referenceDate ?? appConfig.referenceDate;

  return (
    <header className="sticky top-0 z-30 border-b bg-white dark:bg-neutral-950">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 text-slate-900 dark:text-neutral-100">
            <span className="flex size-8 items-center justify-center rounded-md bg-blue-700 text-white dark:bg-blue-600">
              <FileText className="size-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight sm:text-base">PaperTrail</span>
            <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 sm:inline dark:bg-neutral-800 dark:text-neutral-300">
              Operations
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 text-xs text-slate-600 md:flex dark:text-neutral-400">
            <Calendar className="size-3.5 text-slate-400 dark:text-neutral-500" />
            <span className="hidden lg:inline">Reference date:</span>
            <span className="font-medium text-slate-900 dark:text-neutral-100">
              {formatIsoDate(effectiveDate)}
            </span>
          </div>
          <Link to="/tracking" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
            <Search className="size-3.5" />
            Track Order
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
