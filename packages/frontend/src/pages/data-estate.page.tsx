import { useCallback, useId, useState } from 'react';

import type { InProgressSection } from '@/app/navigation';
import { assetTypeLabel } from '@/app/vocabulary';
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
import {
  listCatalogAssets,
  listMetadataSources,
  type CatalogAsset,
} from '@/data';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { formatCount, formatDateTime, formatQuantity } from '@/lib/format';

const ALL_SOURCES = '';

const COLUMNS = [
  { label: 'Asset' },
  { label: 'Type' },
  { label: 'Source' },
  { label: 'Location' },
  { label: 'Last discovered' },
  { label: 'State' },
] as const;

interface Summary {
  total: number;
  present: number;
  noLongerPresent: number;
  sources: number;
  /** Asset types with their number of assets, most frequent first. */
  types: readonly { type: string; count: number }[];
}

function summarise(assets: readonly CatalogAsset[]): Summary {
  const byType = new Map<string, number>();
  const sources = new Set<string>();
  let noLongerPresent = 0;

  for (const asset of assets) {
    byType.set(asset.assetType, (byType.get(asset.assetType) ?? 0) + 1);
    sources.add(asset.sourceId);
    if (asset.isDeleted) noLongerPresent += 1;
  }

  return {
    total: assets.length,
    present: assets.length - noLongerPresent,
    noLongerPresent,
    sources: sources.size,
    types: [...byType]
      .map(([type, count]) => ({ type, count }))
      .sort(
        (a, b) =>
          b.count - a.count ||
          assetTypeLabel(a.type).localeCompare(assetTypeLabel(b.type))
      ),
  };
}

/** Where an asset sits in its source, in words. */
function describeLocation(asset: CatalogAsset): string {
  if (asset.location) return asset.location;
  if (asset.parentSourceAssetId) return `Within ${asset.parentSourceAssetId}`;
  return 'Top level';
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-100 rounded-xl border border-border bg-card p-400">
      <dt className="text-200 leading-200 font-semibold text-muted-foreground">
        {label}
      </dt>
      <dd className="font-numeric text-600 leading-600 font-semibold tabular-nums">
        {value}
      </dd>
    </div>
  );
}

/** The assets stored in the catalogue, with counts and a source filter. */
export function DataEstatePage({ section }: { section: InProgressSection }) {
  const filterId = useId();
  const [sourceId, setSourceId] = useState(ALL_SOURCES);

  const sources = useAsyncResource(listMetadataSources);
  const loadAssets = useCallback(
    () => listCatalogAssets(sourceId === ALL_SOURCES ? {} : { sourceId }),
    [sourceId]
  );
  const assets = useAsyncResource(loadAssets);

  const isFiltered = sourceId !== ALL_SOURCES;
  const isBusy =
    assets.status === 'loading' ||
    (assets.status === 'ready' && assets.isRefreshing);

  const reload = () => {
    assets.reload();
    sources.reload();
  };

  const summary = assets.status === 'ready' ? summarise(assets.data.items) : null;
  const more = assets.status === 'ready' && assets.data.truncated ? '+' : '';

  return (
    <SectionPage
      section={section}
      actions={<RefreshButton onRefresh={reload} isBusy={isBusy} />}
    >
      {sources.status === 'ready' && sources.data.items.length > 0 ? (
        <div className="flex flex-wrap items-center gap-200">
          <label
            htmlFor={filterId}
            className="text-300 leading-300 font-semibold"
          >
            Source
          </label>
          <select
            id={filterId}
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            className="max-w-full rounded-lg border border-input bg-card px-300 py-200 text-300 leading-300 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value={ALL_SOURCES}>All sources</option>
            {sources.data.items.map((source) => (
              <option key={source.id} value={source.id}>
                {source.displayName}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {summary ? (
        <section aria-labelledby="summary-heading" className="flex flex-col gap-300">
          <h2
            id="summary-heading"
            className="font-heading text-500 leading-500 font-semibold"
          >
            Summary
          </h2>
          <dl className="grid grid-cols-2 gap-300 lg:grid-cols-4">
            <SummaryTile
              label="Assets"
              value={`${formatCount(summary.total)}${more}`}
            />
            <SummaryTile
              label="Asset types"
              value={formatCount(summary.types.length)}
            />
            <SummaryTile
              label="Sources with assets"
              value={formatCount(summary.sources)}
            />
            <SummaryTile
              label="No longer present"
              value={formatCount(summary.noLongerPresent)}
            />
          </dl>
          {summary.types.length > 0 ? (
            <ul aria-label="Assets by type" className="flex flex-wrap gap-200">
              {summary.types.map(({ type, count }) => (
                <li
                  key={type}
                  className="inline-flex items-center gap-200 rounded-full border border-border bg-card px-300 py-100 text-200 leading-200"
                >
                  <span className="font-semibold">{assetTypeLabel(type)}</span>
                  <span className="font-numeric text-muted-foreground tabular-nums">
                    {formatCount(count)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-200 leading-200 text-muted-foreground">
            {isFiltered
              ? 'The counts cover the assets of the selected source.'
              : 'The counts cover the assets stored in the catalogue.'}
          </p>
        </section>
      ) : null}

      <section aria-labelledby="assets-heading" className="flex flex-col gap-300">
        <h2
          id="assets-heading"
          className="font-heading text-500 leading-500 font-semibold"
        >
          Assets
        </h2>

        {assets.status === 'loading' ? (
          <LoadingState label="Loading assets" rows={4} />
        ) : assets.status === 'error' ? (
          <ErrorState
            title="The assets could not be loaded"
            message={assets.error}
            onRetry={assets.reload}
          />
        ) : (
          <>
            {assets.refreshError ? (
              <RefreshFailedNotice message={assets.refreshError} />
            ) : null}
            {assets.data.items.length === 0 ? (
              isFiltered ? (
                <EmptyState title="No assets are stored for this source">
                  The catalogue holds no assets for the selected source.
                  Choose another source, or all sources.
                </EmptyState>
              ) : (
                <EmptyState title="The catalogue has no assets yet">
                  Assets appear here once a scan has stored them. Start a
                  scan of a workspace from the Scans area.
                </EmptyState>
              )
            ) : (
              <>
                <DataTable caption="Assets" columns={COLUMNS}>
                  {assets.data.items.map((asset) => (
                    <DataRow key={asset.id}>
                      <DataCell header>
                        <span className="font-semibold">
                          {asset.displayName}
                        </span>
                        <span className="mt-100 block font-monospace text-200 leading-200 break-all text-muted-foreground">
                          {asset.fullyQualifiedName}
                        </span>
                      </DataCell>
                      <DataCell>{assetTypeLabel(asset.assetType)}</DataCell>
                      <DataCell>
                        {asset.sourceDisplayName ?? 'Unknown source'}
                      </DataCell>
                      <DataCell>
                        <span className="break-words">
                          {describeLocation(asset)}
                        </span>
                      </DataCell>
                      <DataCell>
                        <DateTimeCell
                          value={asset.lastDiscoveredAt}
                          text={formatDateTime(asset.lastDiscoveredAt)}
                          fallback="Not recorded"
                        />
                      </DataCell>
                      <DataCell>
                        {asset.isDeleted ? (
                          <TonePill tone="neutral" label="No longer present" />
                        ) : (
                          <TonePill tone="positive" label="Present" />
                        )}
                      </DataCell>
                    </DataRow>
                  ))}
                </DataTable>
                {assets.data.truncated ? (
                  <TruncatedNotice
                    shown={formatQuantity(
                      assets.data.items.length,
                      'asset',
                      'assets'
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