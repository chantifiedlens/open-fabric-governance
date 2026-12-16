import { ArrowRight, Check } from 'lucide-react';

import { GOVERNANCE_SECTIONS, sectionHref } from '@/app/navigation';
import { ROADMAP_PHASES } from '@/app/roadmap';
import { StatusBadge } from '@/components/status-badge.component';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/** What a signed-in user can actually do in this build. */
const AVAILABLE_NOW: readonly { title: string; description: string }[] = [
  {
    title: 'Sign-in with Microsoft Fabric',
    description:
      'The app opens only after you sign in with your Microsoft Fabric account.',
  },
  {
    title: 'A catalogue database',
    description:
      'The app stores sources, assets and scan runs in its own database in your Fabric workspace. Nothing has filled it yet.',
  },
  {
    title: 'Connections, Data Estate and Scans',
    description:
      'These areas list what the catalogue database holds. Scans also takes a request to scan a workspace and reports what stopped it.',
  },
  {
    title: 'Light and dark theme',
    description:
      'The app follows your system setting. Use the theme button in the header to switch.',
  },
];

export function OverviewPage() {
  return (
    <div className="flex flex-col gap-800">
      <div className="flex flex-col gap-300">
        <p className="text-200 leading-200 font-semibold tracking-wide text-brand-foreground uppercase">
          Early development
        </p>
        <h1 className="font-heading text-hero-800 leading-hero-800 font-semibold">
          Overview
        </h1>
        <p className="max-w-3xl text-400 leading-400 text-muted-foreground">
          Open Fabric Governance is a community open-source project that aims
          to bring a data catalogue, sensitive-data classification, data
          quality and lineage to Microsoft Fabric, as an app that runs in your
          own tenant.
        </p>
      </div>

      <section
        aria-labelledby="status-heading"
        className="rounded-xl border border-border border-l-4 border-l-brand-foreground bg-card p-500"
      >
        <h2
          id="status-heading"
          className="font-heading text-400 leading-400 font-semibold"
        >
          This is an early foundation
        </h2>
        <p className="mt-200 max-w-3xl text-300 leading-300 text-muted-foreground">
          This build has the application shell, a first data layer and a
          first scanner. The scanner is built, but it has not completed a
          scan of a real workspace: Microsoft Fabric gives an app a token
          for the Admin APIs only when the app item runs under its own
          identity. Until then Scans reports why a scan stopped, and
          Connections and Data Estate stay empty. The app does not classify
          or assess any data. Every area in the navigation is marked as in
          progress or planned until it is complete.
        </p>
      </section>

      <section aria-labelledby="available-heading">
        <h2
          id="available-heading"
          className="font-heading text-500 leading-500 font-semibold"
        >
          Available now
        </h2>
        <ul className="mt-400 grid gap-300 md:grid-cols-2">
          {AVAILABLE_NOW.map((item) => (
            <li
              key={item.title}
              className="flex gap-300 rounded-xl border border-border bg-card p-400"
            >
              <Check
                aria-hidden="true"
                className="mt-100-nudge icon-size-200 shrink-0 text-brand-foreground"
              />
              <div className="flex flex-col gap-100">
                <h3 className="text-300 leading-300 font-semibold">
                  {item.title}
                </h3>
                <p className="text-300 leading-300 text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="areas-heading">
        <h2
          id="areas-heading"
          className="font-heading text-500 leading-500 font-semibold"
        >
          Governance areas
        </h2>
        <p className="mt-200 max-w-3xl text-300 leading-300 text-muted-foreground">
          An area that is in progress works in part and says which part. A
          planned area does not work yet; select it to read what it is
          intended to do.
        </p>
        <ul className="mt-400 grid gap-300 sm:grid-cols-2 xl:grid-cols-4">
          {GOVERNANCE_SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <li key={section.id}>
                <a
                  href={sectionHref(section.id)}
                  className={`group flex h-full flex-col gap-300 rounded-xl border border-border bg-card p-400 hover:border-brand-foreground ${FOCUS_RING}`}
                >
                  <span className="flex items-center justify-between gap-200">
                    <Icon
                      aria-hidden="true"
                      className="icon-size-300 text-muted-foreground"
                    />
                    <StatusBadge status={section.status} />
                  </span>
                  <span className="flex flex-col gap-100">
                    <span className="text-400 leading-400 font-semibold">
                      {section.label}
                    </span>
                    <span className="text-300 leading-300 text-muted-foreground">
                      {section.summary}
                    </span>
                  </span>
                  <span className="mt-auto flex items-center gap-100 text-200 leading-200 text-muted-foreground">
                    Phase {section.phase}
                    <ArrowRight
                      aria-hidden="true"
                      className="icon-size-100 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    />
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="roadmap-heading">
        <h2
          id="roadmap-heading"
          className="font-heading text-500 leading-500 font-semibold"
        >
          Roadmap
        </h2>
        <p className="mt-200 max-w-3xl text-300 leading-300 text-muted-foreground">
          The project is built in phases by volunteers, so the roadmap has no
          dates.
        </p>
        <ol className="mt-400 overflow-hidden rounded-xl border border-border bg-card">
          {ROADMAP_PHASES.map((phase) => (
            <li
              key={phase.number}
              className="flex flex-wrap items-center gap-x-400 gap-y-200 border-b border-border px-400 py-300 last:border-b-0"
            >
              <span className="w-16 shrink-0 font-monospace text-300 leading-300 text-muted-foreground">
                Phase {phase.number}
              </span>
              <span className="min-w-0 flex-1 basis-48 text-300 leading-300">
                {phase.title}
              </span>
              <StatusBadge status={phase.status} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
