import type { InProgressSection } from '@/app/navigation';
import { describeScanStatus, scanModeLabel } from '@/app/vocabulary';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  RefreshButton,
  RefreshFailedNotice,
  TruncatedNotice,
} from '@/components/data-states.component';
import {
  DataCell,
  DataRow,
  DataTable,
  DateTimeCell,
} from '@/components/data-table.component';
import { ScanWorkspacePanel } from '@/components/scan-workspace-panel.component';
import { SectionPage } from '@/components/section-page.component';
import { TonePill } from '@/components/tone-pill.component';
import { listScanRuns } from '@/data';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { useWorkspaceScan } from '@/hooks/use-workspace-scan';
import { formatCount, formatDateTime, formatQuantity } from '@/lib/format';

const COLUMNS = [
  { label: 'Source' },
  { label: 'Status' },
  { label: 'Mode' },
  { label: 'Started' },
  { label: 'Completed' },
  { label: 'Assets discovered', numeric: true },
  { label: 'Assets updated', numeric: true },
  { label: 'Started by' },
] as const;

const FOLLOW_BUTTON =
  'mt-200 inline-flex items-center rounded-lg border border-border bg-card px-300 py-100 text-200 leading-200 font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * Starts a scan of one workspace, and lists the discovery runs recorded in
 * the catalogue, most recent first.
 */
export function ScansPage({ section }: { section: InProgressSection }) {
  const scans = useAsyncResource(listScanRuns);
  const scan = useWorkspaceScan(scans.reload);
  const isBusy =
    scans.status === 'loading' ||
    (scans.status === 'ready' && scans.isRefreshing);

  // The run that the panel above is following, if it follows one.
  const followedRunId =
    scan.activity.phase === 'running' || scan.activity.phase === 'storing'
      ? scan.activity.scanRunId
      : null;
  const canFollow =
    scan.activity.phase !== 'starting' && followedRunId === null;

  return (
    <SectionPage
      section={section}
      actions={<RefreshButton onRefresh={scans.reload} isBusy={isBusy} />}
    >
      <ScanWorkspacePanel
        activity={scan.activity}
        onStart={scan.start}
        onCheckNow={scan.checkNow}
        onDismiss={scan.dismiss}
      />

      <section aria-labelledby="history-heading" className="flex flex-col gap-300">
        <div className="flex flex-wrap items-baseline justify-between gap-200">
          <h2
            id="history-heading"
            className="font-heading text-500 leading-500 font-semibold"
          >
            Scan history
          </h2>
          {scans.status === 'ready' && scans.data.items.length > 0 ? (
            <p className="text-300 leading-300 text-muted-foreground">
              {formatQuantity(scans.data.items.length, 'scan', 'scans')}, most
              recent first
            </p>
          ) : null}
        </div>

        {scans.status === 'loading' ? (
          <LoadingState label="Loading scan history" />
        ) : scans.status === 'error' ? (
          <ErrorState
            title="The scan history could not be loaded"
            message={scans.error}
            onRetry={scans.reload}
          />
        ) : (
          <>
            {scans.refreshError ? (
              <RefreshFailedNotice message={scans.refreshError} />
            ) : null}
            {scans.data.items.length === 0 ? (
              <EmptyState title="No scans have been recorded">
                Each scan appears here once it has been started. Use Scan
                workspace above to start the first one.
              </EmptyState>
            ) : (
              <>
                <DataTable caption="Scan history" columns={COLUMNS}>
                  {scans.data.items.map((run) => {
                    const status = describeScanStatus(run.status);
                    return (
                      <DataRow key={run.id}>
                        <DataCell header>
                          <span className="font-semibold">
                            {run.sourceDisplayName ?? 'Unknown source'}
                          </span>
                        </DataCell>
                        <DataCell>
                          <TonePill tone={status.tone} label={status.label} />
                          {run.errorSummary ? (
                            <span className="mt-100 block text-muted-foreground">
                              {run.errorSummary}
                            </span>
                          ) : null}
                          {run.status === 'running' ? (
                            run.id === followedRunId ? (
                              <span className="mt-100 block text-200 leading-200 text-muted-foreground">
                                Followed above
                              </span>
                            ) : canFollow ? (
                              <span className="block">
                                <button
                                  type="button"
                                  className={FOLLOW_BUTTON}
                                  onClick={() => scan.resume(run.id)}
                                >
                                  Check progress
                                </button>
                              </span>
                            ) : null
                          ) : null}
                        </DataCell>
                        <DataCell>{scanModeLabel(run.scanMode)}</DataCell>
                        <DataCell>
                          <DateTimeCell
                            value={run.startedAt}
                            text={formatDateTime(run.startedAt)}
                            fallback="Not recorded"
                          />
                        </DataCell>
                        <DataCell>
                          <DateTimeCell
                            value={run.completedAt}
                            text={formatDateTime(run.completedAt)}
                            fallback="Not completed"
                          />
                        </DataCell>
                        <DataCell numeric>
                          {formatCount(run.assetsDiscovered)}
                        </DataCell>
                        <DataCell numeric>
                          {formatCount(run.assetsUpdated)}
                        </DataCell>
                        <DataCell>
                          {run.initiatedBy ? (
                            <span className="break-all">
                              {run.initiatedBy}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              Not recorded
                            </span>
                          )}
                        </DataCell>
                      </DataRow>
                    );
                  })}
                </DataTable>
                {scans.data.truncated ? (
                  <TruncatedNotice
                    shown={formatQuantity(
                      scans.data.items.length,
                      'scan',
                      'scans'
                    )}
                  />
                ) : null}
              </>
            )}
          </>
        )}
      </section>
    </SectionPage>
  );
}