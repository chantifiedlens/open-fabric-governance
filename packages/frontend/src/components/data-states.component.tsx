import { CircleAlert, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const BUTTON = cn(
  'inline-flex shrink-0 items-center gap-200 rounded-lg border border-border bg-card px-300 py-200 text-[length:var(--text-300)] leading-300 font-semibold text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_RING
);

/**
 * The states of a list that is read from the data service. A list shows
 * exactly one of loading, empty, error or its rows, so that "no records" and
 * "could not read the records" are never confused.
 */

export function LoadingState({
  label,
  rows = 3,
}: {
  /** What is loading, for assistive technology: `Loading sources`. */
  label: string;
  rows?: number;
}) {
  return (
    <div role="status" className="flex flex-col gap-200">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-12 rounded-lg bg-muted motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  /** Why the list is empty and what would fill it. */
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-200 rounded-xl border border-dashed border-border bg-card px-500 py-800 text-center">
      <Inbox aria-hidden="true" className="icon-size-500 text-muted-foreground" />
      <p className="text-400 leading-400 font-semibold">{title}</p>
      <p className="max-w-xl text-300 leading-300 text-muted-foreground">
        {children}
      </p>
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  /** A message that is safe to show. See `describeDataError`. */
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start gap-300 rounded-xl border border-border border-l-4 border-l-destructive bg-card p-400"
    >
      <CircleAlert
        aria-hidden="true"
        className="mt-100-nudge icon-size-300 shrink-0 text-muted-foreground"
      />
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-100">
        <p className="text-300 leading-300 font-semibold">{title}</p>
        <p className="text-300 leading-300 text-muted-foreground">{message}</p>
      </div>
      <button type="button" className={BUTTON} onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

/** Shown above a list that is still on screen after a failed refresh. */
export function RefreshFailedNotice({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-xl border border-border border-l-4 border-l-destructive bg-card px-400 py-300 text-300 leading-300"
    >
      The list could not be refreshed, so it may be out of date. {message}
    </p>
  );
}

/** Shown when a list stopped reading before the end of its records. */
export function TruncatedNotice({ shown }: { shown: string }) {
  return (
    <p className="text-200 leading-200 text-muted-foreground">
      Only the first {shown} are listed. More records exist than this page
      reads.
    </p>
  );
}

export function RefreshButton({
  onRefresh,
  isBusy,
}: {
  onRefresh: () => void;
  isBusy: boolean;
}) {
  return (
    <button
      type="button"
      className={BUTTON}
      onClick={onRefresh}
      disabled={isBusy}
    >
      <RefreshCw
        aria-hidden="true"
        className={cn(
          'icon-size-200',
          isBusy && 'motion-safe:animate-spin'
        )}
      />
      {isBusy ? 'Loading…' : 'Refresh'}
    </button>
  );
}