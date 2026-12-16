import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  LoaderCircle,
  type LucideIcon,
} from 'lucide-react';

import type { Tone } from '@/app/vocabulary';
import { cn } from '@/lib/utils';

const ICONS: Record<Tone, LucideIcon> = {
  positive: CircleCheck,
  negative: CircleAlert,
  active: LoaderCircle,
  neutral: CircleDashed,
};

// The label always carries the meaning. The icon and the border colour only
// reinforce it, so the state never depends on colour alone.
const STYLES: Record<Tone, string> = {
  positive: 'border-brand-foreground text-brand-foreground',
  negative: 'border-destructive text-foreground',
  active: 'border-brand-foreground text-foreground',
  neutral: 'border-border text-muted-foreground',
};

/** A labelled state of a record, such as a connection or scan status. */
export function TonePill({ tone, label }: { tone: Tone; label: string }) {
  const Icon = ICONS[tone];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-100 rounded-full border px-200 py-100-nudge text-[length:var(--text-200)] leading-200 font-semibold whitespace-nowrap',
        STYLES[tone]
      )}
    >
      <Icon aria-hidden="true" className="icon-size-100 shrink-0" />
      {label}
    </span>
  );
}