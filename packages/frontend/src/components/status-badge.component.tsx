import { cn } from '@/lib/utils';

export type Status = 'available' | 'in-progress' | 'planned';

const LABELS: Record<Status, string> = {
  available: 'Available',
  'in-progress': 'In progress',
  planned: 'Planned',
};

const STYLES: Record<Status, string> = {
  available: 'border-brand-foreground text-brand-foreground',
  'in-progress': 'border-brand-foreground text-brand-foreground',
  planned: 'border-border text-muted-foreground',
};

/** A text label for the state of an area or a roadmap phase. */
export function StatusBadge({
  status,
  className,
}: {
  status: Status;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-200 py-100-nudge text-[length:var(--text-200)] leading-200 font-semibold whitespace-nowrap',
        STYLES[status],
        className
      )}
    >
      {LABELS[status]}
    </span>
  );
}
