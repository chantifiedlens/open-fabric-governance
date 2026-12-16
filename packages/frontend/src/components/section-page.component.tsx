import { ArrowLeft, Check, CircleDashed } from 'lucide-react';
import type { ReactNode } from 'react';

import { sectionHref, type InProgressSection } from '@/app/navigation';
import { StatusBadge } from '@/components/status-badge.component';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * The frame of an area that works in part. The content comes from the data
 * service; below it the page states which parts of the area work in this
 * build and which are still planned, so that a working list is not mistaken
 * for a finished area.
 */
export function SectionPage({
  section,
  actions,
  children,
}: {
  section: InProgressSection;
  /** Controls for the page, shown next to the title. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const Icon = section.icon;

  return (
    <div className="flex flex-col gap-600">
      <div className="flex flex-col gap-300">
        <div className="flex flex-wrap items-center gap-300">
          <Icon
            aria-hidden="true"
            className="icon-size-400 text-muted-foreground"
          />
          <StatusBadge status="in-progress" />
          <span className="text-200 leading-200 text-muted-foreground">
            Phase {section.phase}
          </span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-300">
          <h1 className="font-heading text-hero-800 leading-hero-800 font-semibold">
            {section.label}
          </h1>
          {actions}
        </div>
        <p className="max-w-3xl text-400 leading-400 text-muted-foreground">
          {section.summary}
        </p>
      </div>

      {children}

      <section
        aria-labelledby="scope-heading"
        className="rounded-xl border border-border bg-card p-500"
      >
        <h2
          id="scope-heading"
          className="font-heading text-400 leading-400 font-semibold"
        >
          What this area does today
        </h2>
        <p className="mt-200 max-w-3xl text-300 leading-300 text-muted-foreground">
          {section.scope}
        </p>
        <div className="mt-400 grid gap-500 md:grid-cols-2">
          <div>
            <h3 className="text-300 leading-300 font-semibold">
              Works in this build
            </h3>
            <ul className="mt-200 flex flex-col gap-200 text-300 leading-300">
              {section.availableNow.map((item) => (
                <li key={item} className="flex gap-200">
                  <Check
                    aria-hidden="true"
                    className="mt-100-nudge icon-size-200 shrink-0 text-brand-foreground"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-300 leading-300 font-semibold">
              Still planned
            </h3>
            <ul className="mt-200 flex flex-col gap-200 text-300 leading-300 text-muted-foreground">
              {section.stillPlanned.map((item) => (
                <li key={item} className="flex gap-200">
                  <CircleDashed
                    aria-hidden="true"
                    className="mt-100-nudge icon-size-200 shrink-0"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <p>
        <a
          href={sectionHref('overview')}
          className={`inline-flex items-center gap-200 rounded-lg text-300 leading-300 font-semibold text-brand-foreground underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          <ArrowLeft aria-hidden="true" className="icon-size-200" />
          Back to Overview
        </a>
      </p>
    </div>
  );
}