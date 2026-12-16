import { ArrowLeft, Info } from 'lucide-react';

import { sectionHref, type PlannedSection } from '@/app/navigation';
import { getRoadmapPhase } from '@/app/roadmap';
import { StatusBadge } from '@/components/status-badge.component';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * The page shown for every area that is not built yet. It states plainly that
 * the area is unavailable and describes the intention, without controls or
 * sample figures that could be mistaken for working functionality.
 */
export function PlannedSectionPage({ section }: { section: PlannedSection }) {
  const phase = getRoadmapPhase(section.phase);
  const Icon = section.icon;

  return (
    <div className="flex flex-col gap-600">
      <div className="flex flex-col gap-300">
        <div className="flex flex-wrap items-center gap-300">
          <Icon
            aria-hidden="true"
            className="icon-size-400 text-muted-foreground"
          />
          <StatusBadge status="planned" />
          <span className="text-200 leading-200 text-muted-foreground">
            Phase {phase.number}
          </span>
        </div>
        <h1 className="font-heading text-hero-800 leading-hero-800 font-semibold">
          {section.label}
        </h1>
        <p className="max-w-3xl text-400 leading-400 text-muted-foreground">
          {section.summary}
        </p>
      </div>

      <section
        aria-labelledby="availability-heading"
        className="flex gap-300 rounded-xl border border-border bg-card p-500"
      >
        <Info
          aria-hidden="true"
          className="mt-100-nudge icon-size-300 shrink-0 text-muted-foreground"
        />
        <div className="flex flex-col gap-200">
          <h2
            id="availability-heading"
            className="font-heading text-400 leading-400 font-semibold"
          >
            This area is not available yet
          </h2>
          <p className="max-w-3xl text-300 leading-300 text-muted-foreground">
            {section.label} is planned for phase {phase.number} of the
            roadmap: {phase.title}. Nothing here works yet, and no data is
            collected or shown.
          </p>
        </div>
      </section>

      <section aria-labelledby="intended-heading">
        <h2
          id="intended-heading"
          className="font-heading text-500 leading-500 font-semibold"
        >
          What this area is intended to do
        </h2>
        <ul className="mt-300 flex max-w-3xl list-disc flex-col gap-200 pl-500 text-300 leading-300 marker:text-muted-foreground">
          {section.intendedCapabilities.map((capability) => (
            <li key={capability}>{capability}</li>
          ))}
        </ul>
        <p className="mt-400 max-w-3xl text-300 leading-300 text-muted-foreground">
          These are intentions, not commitments. The scope may change as the
          project develops.
        </p>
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
