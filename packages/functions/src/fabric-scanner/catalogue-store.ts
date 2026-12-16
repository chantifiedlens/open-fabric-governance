/**
 * Reads and writes of the catalogue that the scan operations need.
 *
 * Everything goes through the typed Rayfin data client of the invocation, so
 * it runs with the identity and the database permissions of the person who
 * started the operation, not with the identity of the app. There is no raw
 * SQL here.
 *
 * The data API has no constraint across fields, so nothing in the database
 * stops two records for the same workspace or the same asset. This module
 * therefore always looks a record up before it creates one. Two operations
 * that run at the same moment could still both create it; the operations
 * refuse a second scan of a workspace while one is running for that reason.
 */
import type { RayfinContext } from '@microsoft/fabric-user-data-functions';
import type { UniversalAppSchema } from '@rayfin-app/shared';

import { FIELD_LIMITS } from './field-limits.js';
import { FABRIC_PROVIDER_TYPE } from './identifiers.js';
import type { MappedAsset } from './scan-result-mapper.js';

/** The typed data client that a function receives from its context. */
export type CatalogueData = ReturnType<
  RayfinContext<UniversalAppSchema>['getDataClient']
>;

const PAGE_SIZE = 100;
/** The most assets of one source that are read to find existing records. */
const MAX_INDEXED_ASSETS = 20_000;

export interface StoredSource {
  id: string;
  displayName: string;
  sourceIdentifier: string;
}

export interface StoredScanRun {
  id: string;
  sourceId: string;
  status: string;
  providerScanId: string | null;
  providerStatus: string | null;
  startedAt: Date;
  assetsDiscovered: number;
  assetsUpdated: number;
  errorSummary: string | null;
}

export interface IndexedAsset {
  id: string;
  lastDiscoveredAt: Date | null;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string' && value.length > 0) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function toText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function toCount(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 0
    ? Math.trunc(parsed)
    : 0;
}

function limit(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

// ---- Sources ---------------------------------------------------------------

/** The source that stands for a workspace, or `null` when there is none. */
export async function findWorkspaceSource(
  data: CatalogueData,
  workspaceId: string
): Promise<StoredSource | null> {
  const row = await data.MetadataSource.select([
    'id',
    'displayName',
    'sourceIdentifier',
  ])
    .where({
      providerType: { eq: FABRIC_PROVIDER_TYPE },
      sourceIdentifier: { eq: workspaceId },
    })
    .orderBy({ createdAt: 'asc' })
    .findFirst();
  return row
    ? {
        id: row.id,
        displayName: row.displayName,
        sourceIdentifier: row.sourceIdentifier,
      }
    : null;
}

/**
 * Registers a workspace as a source. Its name is not known before the first
 * scan has answered, so the identifier stands in for it until then.
 */
export async function createWorkspaceSource(
  data: CatalogueData,
  workspaceId: string,
  now: Date
): Promise<StoredSource> {
  const created = await data.MetadataSource.create({
    providerType: FABRIC_PROVIDER_TYPE,
    displayName: workspaceId,
    sourceIdentifier: workspaceId,
    connectionStatus: 'not-tested',
    createdAt: now,
    updatedAt: now,
  });
  return {
    id: created.id,
    displayName: workspaceId,
    sourceIdentifier: workspaceId,
  };
}

export async function getSource(
  data: CatalogueData,
  sourceId: string
): Promise<StoredSource | null> {
  const row = await data.MetadataSource.select([
    'id',
    'displayName',
    'sourceIdentifier',
  ])
    .where({ id: { eq: sourceId } })
    .findFirst();
  return row
    ? {
        id: row.id,
        displayName: row.displayName,
        sourceIdentifier: row.sourceIdentifier,
      }
    : null;
}

export async function markSourceFailed(
  data: CatalogueData,
  sourceId: string,
  now: Date
): Promise<void> {
  await data.MetadataSource.update(
    { id: sourceId },
    { connectionStatus: 'failed', updatedAt: now }
  );
}

export async function markSourceDiscovered(
  data: CatalogueData,
  sourceId: string,
  workspaceName: string,
  now: Date
): Promise<void> {
  await data.MetadataSource.update(
    { id: sourceId },
    {
      displayName: limit(workspaceName, FIELD_LIMITS.source.displayName),
      connectionStatus: 'connected',
      updatedAt: now,
      lastSuccessfulDiscoveryAt: now,
    }
  );
}

// ---- Scan runs -------------------------------------------------------------

interface ScanRunRow {
  id: string;
  source_id: unknown;
  status: unknown;
  providerScanId?: unknown;
  providerStatus?: unknown;
  startedAt: unknown;
  assetsDiscovered: unknown;
  assetsUpdated: unknown;
  errorSummary?: unknown;
}

function toStoredScanRun(row: ScanRunRow): StoredScanRun | null {
  const startedAt = toDate(row.startedAt);
  const sourceId = toText(row.source_id);
  if (!startedAt || !sourceId) return null;
  return {
    id: row.id,
    sourceId,
    status: toText(row.status) ?? '',
    providerScanId: toText(row.providerScanId),
    providerStatus: toText(row.providerStatus),
    startedAt,
    assetsDiscovered: toCount(row.assetsDiscovered),
    assetsUpdated: toCount(row.assetsUpdated),
    errorSummary: toText(row.errorSummary),
  };
}

function selectScanRuns(data: CatalogueData) {
  return data.ScanRun.select([
    'id',
    'source_id',
    'status',
    'providerScanId',
    'providerStatus',
    'startedAt',
    'assetsDiscovered',
    'assetsUpdated',
    'errorSummary',
  ]);
}

export async function getScanRun(
  data: CatalogueData,
  scanRunId: string
): Promise<StoredScanRun | null> {
  const row = await selectScanRuns(data)
    .where({ id: { eq: scanRunId } })
    .findFirst();
  return row ? toStoredScanRun(row) : null;
}

/** The most recent run of a source that has not finished, if there is one. */
export async function findRunningScan(
  data: CatalogueData,
  sourceId: string
): Promise<StoredScanRun | null> {
  const row = await selectScanRuns(data)
    .where({ source_id: { eq: sourceId }, status: { eq: 'running' } })
    .orderBy({ startedAt: 'desc' })
    .findFirst();
  return row ? toStoredScanRun(row) : null;
}

export async function createScanRun(
  data: CatalogueData,
  input: { sourceId: string; startedAt: Date; initiatedBy: string | null }
): Promise<string> {
  const initiatedBy = input.initiatedBy
    ? limit(input.initiatedBy, FIELD_LIMITS.scanRun.initiatedBy)
    : null;
  const created = await data.ScanRun.create({
    source_id: input.sourceId,
    scanMode: 'full',
    status: 'running',
    startedAt: input.startedAt,
    assetsDiscovered: 0,
    assetsUpdated: 0,
    ...(initiatedBy ? { initiatedBy } : {}),
  });
  return created.id;
}

export interface ScanRunChanges {
  status?: 'running' | 'succeeded' | 'failed';
  providerScanId?: string;
  providerStatus?: string;
  completedAt?: Date;
  assetsDiscovered?: number;
  assetsUpdated?: number;
  errorSummary?: string;
}

export async function updateScanRun(
  data: CatalogueData,
  scanRunId: string,
  changes: ScanRunChanges
): Promise<void> {
  await data.ScanRun.update(
    { id: scanRunId },
    {
      ...(changes.status !== undefined && { status: changes.status }),
      ...(changes.providerScanId !== undefined && {
        providerScanId: limit(
          changes.providerScanId,
          FIELD_LIMITS.scanRun.providerScanId
        ),
      }),
      ...(changes.providerStatus !== undefined && {
        providerStatus: limit(
          changes.providerStatus,
          FIELD_LIMITS.scanRun.providerStatus
        ),
      }),
      ...(changes.completedAt !== undefined && {
        completedAt: changes.completedAt,
      }),
      ...(changes.assetsDiscovered !== undefined && {
        assetsDiscovered: changes.assetsDiscovered,
      }),
      ...(changes.assetsUpdated !== undefined && {
        assetsUpdated: changes.assetsUpdated,
      }),
      ...(changes.errorSummary !== undefined && {
        errorSummary: limit(
          changes.errorSummary,
          FIELD_LIMITS.scanRun.errorSummary
        ),
      }),
    }
  );
}

// ---- Assets ----------------------------------------------------------------

/**
 * The assets that the catalogue holds for a source, by the identifier the
 * source gives them. When two records share an identifier, the first one
 * read is used and the other is left alone: nothing is deleted here.
 */
export async function loadAssetIndex(
  data: CatalogueData,
  sourceId: string
): Promise<Map<string, IndexedAsset>> {
  const index = new Map<string, IndexedAsset>();
  let cursor: string | undefined;
  let read = 0;

  for (;;) {
    const query = data.CatalogAsset.select([
      'id',
      'sourceAssetId',
      'lastDiscoveredAt',
    ])
      .where({ source_id: { eq: sourceId } })
      .orderBy({ sourceAssetId: 'asc' })
      .first(PAGE_SIZE);
    const page = await (cursor ? query.after(cursor) : query).executePaginated();

    for (const row of page.items) {
      if (!index.has(row.sourceAssetId)) {
        index.set(row.sourceAssetId, {
          id: row.id,
          lastDiscoveredAt: toDate(row.lastDiscoveredAt),
        });
      }
    }
    read += page.items.length;

    const next = page.hasNextPage === true ? page.endCursor : undefined;
    if (!next || page.items.length === 0) return index;
    if (read >= MAX_INDEXED_ASSETS) {
      throw new Error(
        'The source has more catalogue assets than one scan can reconcile.'
      );
    }
    cursor = next;
  }
}

export async function createAsset(
  data: CatalogueData,
  sourceId: string,
  asset: MappedAsset,
  discoveredAt: Date
): Promise<string> {
  const created = await data.CatalogAsset.create({
    source_id: sourceId,
    sourceAssetId: asset.sourceAssetId,
    assetType: asset.assetType,
    displayName: asset.displayName,
    fullyQualifiedName: asset.fullyQualifiedName,
    lastDiscoveredAt: discoveredAt,
    isDeleted: false,
    ...(asset.parentSourceAssetId
      ? { parentSourceAssetId: asset.parentSourceAssetId }
      : {}),
    ...(asset.description ? { description: asset.description } : {}),
    ...(asset.location ? { location: asset.location } : {}),
    ...(asset.sourceModifiedAt
      ? { sourceModifiedAt: asset.sourceModifiedAt }
      : {}),
  });
  return created.id;
}

/**
 * Brings a stored asset up to date with what the scan found. Every field the
 * scanner owns is written, so a value that the source has cleared is cleared
 * here too. The asset was found, so it is not marked as deleted.
 */
export async function updateAsset(
  data: CatalogueData,
  assetId: string,
  asset: MappedAsset,
  discoveredAt: Date
): Promise<void> {
  await data.CatalogAsset.update(
    { id: assetId },
    {
      assetType: asset.assetType,
      displayName: asset.displayName,
      fullyQualifiedName: asset.fullyQualifiedName,
      parentSourceAssetId: asset.parentSourceAssetId,
      description: asset.description,
      location: asset.location,
      sourceModifiedAt: asset.sourceModifiedAt,
      lastDiscoveredAt: discoveredAt,
      isDeleted: false,
    }
  );
}