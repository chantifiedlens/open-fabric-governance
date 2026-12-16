import type { InProgressSection } from '@/app/navigation';
import { describeConnectionStatus, providerLabel } from '@/app/vocabulary';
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
import { SectionPage } from '@/components/section-page.component';
import { TonePill } from '@/components/tone-pill.component';
import { listMetadataSources } from '@/data';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatDateTime, formatQuantity } from '@/lib/format';

const COLUMNS = [
  { label: 'Source' },
  { label: 'Provider' },
  { label: 'Source identifier' },
  { label: 'Connection status' },
  { label: 'Last successful discovery' },
  { label: 'Last updated' },
] as const;

/** The sources stored in the catalogue. */
export function ConnectionsPage({ section }: { section: InProgressSection }) {
  const sources = useAsyncResource(listMetadataSources);
  const isBusy =
    sources.status === 'loading' ||
    (sources.status === 'ready' && sources.isRefreshing);

  return (
    <SectionPage
      section={section}
      actions={<RefreshButton onRefresh={sources.reload} isBusy={isBusy} />}
    >
      <section aria-labelledby="sources-heading" className="flex flex-col gap-300">
        <div className="flex flex-wrap items-baseline justify-between gap-200">
          <h2
            id="sources-heading"
            className="font-heading text-500 leading-500 font-semibold"
          >
            Sources
          </h2>
          {sources.status === 'ready' && sources.data.items.length > 0 ? (
            <p className="text-300 leading-300 text-muted-foreground">
              {formatQuantity(sources.data.items.length, 'source', 'sources')}
            </p>
          ) : null}
        </div>

        {sources.status === 'loading' ? (
          <LoadingState label="Loading sources" />
        ) : sources.status === 'error' ? (
          <ErrorState
            title="The sources could not be loaded"
            message={sources.error}
            onRetry={sources.reload}
          />
        ) : (
          <>
            {sources.refreshError ? (
              <RefreshFailedNotice message={sources.refreshError} />
            ) : null}
            {sources.data.items.length === 0 ? (
              <EmptyState title="No sources have been registered">
                A workspace appears here as a source once it has been
                scanned. Start a scan from the Scans area.
              </EmptyState>
            ) : (
              <>
                <DataTable caption="Sources" columns={COLUMNS}>
                  {sources.data.items.map((source) => {
                    const status = describeConnectionStatus(
                      source.connectionStatus
                    );
                    return (
                      <DataRow key={source.id}>
                        <DataCell header>
                          <span className="font-semibold">
                            {source.displayName}
                          </span>
                          {source.description ? (
                            <span className="mt-100 block text-muted-foreground">
                              {source.description}
                            </span>
                          ) : null}
                        </DataCell>
                        <DataCell>
                          {providerLabel(source.providerType)}
                        </DataCell>
                        <DataCell>
                          <span className="font-monospace break-all">
                            {source.sourceIdentifier}
                          </span>
                        </DataCell>
                        <DataCell>
                          <TonePill tone={status.tone} label={status.label} />
                        </DataCell>
                        <DataCell>
                          <DateTimeCell
                            value={source.lastSuccessfulDiscoveryAt}
                            text={formatDateTime(
                              source.lastSuccessfulDiscoveryAt
                            )}
                            fallback="Never"
                          />
                        </DataCell>
                        <DataCell>
                          <DateTimeCell
                            value={source.updatedAt}
                            text={formatDateTime(source.updatedAt)}
                            fallback="Not recorded"
                          />
                        </DataCell>
                      </DataRow>
                    );
                  })}
                </DataTable>
                {sources.data.truncated ? (
                  <TruncatedNotice
                    shown={formatQuantity(
                      sources.data.items.length,
                      'source',
                      'sources'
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