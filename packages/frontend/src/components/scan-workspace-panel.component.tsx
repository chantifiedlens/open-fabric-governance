import { CircleAlert, CircleCheck, LoaderCircle, ScanSearch } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

import { sectionHref } from '@/app/navigation';
import type { ScanActivity } from '@/app/workspace-scan.controller';
import { parseWorkspaceId, type ScanSummary } from '@/data';
import { formatCount, formatQuantity, humanise } from '@/lib/format';
import { cn } from '@/lib/utils';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const PRIMARY_BUTTON = cn(
  'inline-flex shrink-0 items-center gap-200 rounded-lg bg-primary px-400 py-200 text-[length:var(--text-300)] leading-300 font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_RING
);

const SECONDARY_BUTTON = cn(
  'inline-flex shrink-0 items-center gap-200 rounded-lg border border-border bg-card px-300 py-200 text-[length:var(--text-300)] leading-300 font-semibold text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60',
  FOCUS_RING
);

const LINK = cn(
  'rounded-lg font-semibold text-brand-foreground underline-offset-4 hover:underline',
  FOCUS_RING
);

/** What the scanning service calls the states of a scan, in plain words. */
const PROVIDER_STATES: Record<string, string> = {
  NotStarted: 'waiting to start',
  Running: 'running',
  Succeeded: 'finished',
};

function providerState(value: string | null): string {
  if (value === null) return 'not known yet';
  return Object.hasOwn(PROVIDER_STATES, value)
    ? PROVIDER_STATES[value]
    : humanise(value).toLowerCase();
}

function Outcome({
  tone,
  title,
  children,
  onClose,
}: {
  tone: 'progress' | 'success' | 'failure';
  title: string;
  children: ReactNode;
  onClose?: () => void;
}) {
  const Icon =
    tone === 'success'
      ? CircleCheck
      : tone === 'failure'
        ? CircleAlert
        : LoaderCircle;
  return (
    <div
      // A failure interrupts; progress and success are announced politely.
      role={tone === 'failure' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-start gap-300 rounded-xl border border-border border-l-4 bg-background p-400',
        tone === 'failure' ? 'border-l-destructive' : 'border-l-brand-foreground'
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          'mt-100-nudge icon-size-300 shrink-0',
          tone === 'failure' ? 'text-muted-foreground' : 'text-brand-foreground',
          tone === 'progress' && 'motion-safe:animate-spin'
        )}
      />
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-200 text-300 leading-300">
        <p className="font-semibold">{title}</p>
        {children}
      </div>
      {onClose ? (
        <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>
          Close
        </button>
      ) : null}
    </div>
  );
}

function Summary({ summary }: { summary: ScanSummary }) {
  return (
    <>
      <p>
        <span className="font-semibold">{summary.workspaceName}</span>:{' '}
        {formatQuantity(summary.assetsDiscovered, 'asset', 'assets')}{' '}
        discovered, {formatCount(summary.assetsCreated)} new and{' '}
        {formatCount(summary.assetsUpdated)} updated.
      </p>
      {summary.itemsSkipped > 0 ? (
        <p className="text-muted-foreground">
          {formatQuantity(summary.itemsSkipped, 'entry', 'entries')} of the
          scan result could not be used and{' '}
          {summary.itemsSkipped === 1 ? 'was' : 'were'} left out.
        </p>
      ) : null}
      {summary.unsupportedCollections.length > 0 ? (
        <div className="text-muted-foreground">
          <p>
            The workspace also holds item types that this version does not
            store yet:
          </p>
          <ul
            aria-label="Item types that are not stored yet"
            className="mt-100 flex flex-wrap gap-200"
          >
            {summary.unsupportedCollections.map((collection) => (
              <li
                key={collection.name}
                className="rounded-full border border-border px-300 py-100 text-200 leading-200"
              >
                {collection.name} ({formatCount(collection.count)})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p>
        See the result in{' '}
        <a href={sectionHref('data-estate')} className={LINK}>
          Data Estate
        </a>{' '}
        and the workspace in{' '}
        <a href={sectionHref('connections')} className={LINK}>
          Connections
        </a>
        .
      </p>
    </>
  );
}

/**
 * Starts a scan of one workspace and shows how it goes: submitted, running,
 * storing, completed or failed.
 */
export function ScanWorkspacePanel({
  activity,
  onStart,
  onCheckNow,
  onDismiss,
}: {
  activity: ScanActivity;
  onStart: (workspaceId: string) => void;
  onCheckNow: () => void;
  onDismiss: () => void;
}) {
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();
  const [value, setValue] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const isBusy =
    activity.phase === 'starting' ||
    activity.phase === 'running' ||
    activity.phase === 'storing';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const workspaceId = parseWorkspaceId(value);
    if (!workspaceId) {
      setInputError(
        value.trim().length === 0
          ? 'Enter the ID of the workspace to scan.'
          : 'This is not a workspace ID. Enter a GUID such as 00000000-0000-0000-0000-000000000000, or paste the address of the workspace.'
      );
      return;
    }
    setInputError(null);
    onStart(workspaceId);
  };

  return (
    <section
      aria-labelledby="scan-heading"
      className="flex flex-col gap-400 rounded-xl border border-border bg-card p-500"
    >
      <div className="flex flex-col gap-200">
        <h2
          id="scan-heading"
          className="font-heading text-500 leading-500 font-semibold"
        >
          Scan a workspace
        </h2>
        <p className="max-w-3xl text-300 leading-300 text-muted-foreground">
          A scan asks Microsoft Fabric for the metadata of one workspace and
          stores the workspace and its items in the catalogue. It reads names
          and descriptions only: no data, no expressions and no user details.
        </p>
        <p className="max-w-3xl text-300 leading-300 text-muted-foreground">
          <span className="font-semibold text-foreground">
            What a scan needs.
          </span>{' '}
          The app item must run under its own identity in Microsoft Fabric,
          and that identity must be allowed to use the read-only Admin APIs.
          When that is not so, the scan stops and this page says why.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-200">
        <label htmlFor={inputId} className="text-300 leading-300 font-semibold">
          Workspace ID
        </label>
        <div className="flex flex-wrap items-start gap-200">
          <input
            id={inputId}
            type="text"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (inputError) setInputError(null);
            }}
            disabled={isBusy}
            maxLength={2048}
            autoComplete="off"
            spellCheck={false}
            aria-describedby={inputError ? `${helpId} ${errorId}` : helpId}
            aria-invalid={inputError ? true : undefined}
            className={cn(
              'min-w-0 flex-1 basis-80 rounded-lg border border-input bg-background px-300 py-200 font-monospace text-[length:var(--text-300)] leading-300 text-foreground disabled:cursor-not-allowed disabled:opacity-60',
              FOCUS_RING
            )}
          />
          <button type="submit" className={PRIMARY_BUTTON} disabled={isBusy}>
            <ScanSearch aria-hidden="true" className="icon-size-200" />
            Scan workspace
          </button>
        </div>
        <p
          id={helpId}
          className="max-w-3xl text-200 leading-200 text-muted-foreground"
        >
          Open the workspace in Microsoft Fabric. Its ID is the GUID that
          follows <span className="font-monospace">/groups/</span> in the
          address of the page. You can paste the ID or the whole address.
        </p>
        {inputError ? (
          <p id={errorId} role="alert" className="text-300 leading-300">
            <CircleAlert
              aria-hidden="true"
              className="mr-100 inline icon-size-200 align-text-bottom text-destructive"
            />
            {inputError}
          </p>
        ) : null}
      </form>

      {activity.phase === 'starting' ? (
        <Outcome tone="progress" title="Submitting the scan…">
          <p className="text-muted-foreground">
            The workspace is being submitted to the scanning service.
          </p>
        </Outcome>
      ) : null}

      {activity.phase === 'running' ? (
        <Outcome tone="progress" title="Scan submitted">
          <p>
            The scanning service reports that the scan is{' '}
            <span className="font-semibold">
              {providerState(activity.providerStatus)}
            </span>
            .
          </p>
          <p className="text-muted-foreground">
            Progress is checked every 30 seconds. You can leave this page:
            the scan continues, and you can pick it up again from the scan
            history.
          </p>
          {activity.notice ? <p>{activity.notice}</p> : null}
          <p>
            <button
              type="button"
              className={SECONDARY_BUTTON}
              onClick={onCheckNow}
              disabled={activity.isChecking}
            >
              {activity.isChecking ? 'Checking…' : 'Check progress now'}
            </button>
          </p>
        </Outcome>
      ) : null}

      {activity.phase === 'storing' ? (
        <Outcome tone="progress" title="Storing the results…">
          <p className="text-muted-foreground">
            The scan has finished. The workspace and its items are being
            stored in the catalogue.
            {activity.assetsProcessed !== null &&
            activity.assetsDiscovered !== null
              ? ` ${formatCount(activity.assetsProcessed)} of ${formatCount(activity.assetsDiscovered)} assets stored so far.`
              : ''}
          </p>
        </Outcome>
      ) : null}

      {activity.phase === 'succeeded' ? (
        <Outcome tone="success" title="Scan completed" onClose={onDismiss}>
          <Summary summary={activity.summary} />
        </Outcome>
      ) : null}

      {activity.phase === 'failed' ? (
        <Outcome
          tone="failure"
          title="The scan did not complete"
          onClose={onDismiss}
        >
          <p>{activity.message}</p>
        </Outcome>
      ) : null}
    </section>
  );
}