import { getRayfinClient, type AppClient } from '@/lib/rayfin-client';

import type {
  CatalogAsset,
  CatalogAssetChanges,
  NewCatalogAsset,
} from './catalogue.types';
import { DataAccessError, guarded } from './data-access-error';
import { FIELD_LIMITS } from './field-limits';
import { toBoolean, toDate, toOptionalText, toText } from './normalise';
import { PAGE_SIZE, readAllPages, type Listing } from './paging';
import {
  optionalDate,
  optionalText,
  requireDate,
  requireId,
  requireText,
} from './validation';

const LIMITS = FIELD_LIMITS.CatalogAsset;

interface AssetRow {
  id: string;
  source_id?: unknown;
  source?: { displayName?: unknown } | null;
  sourceAssetId?: unknown;
  parentSourceAssetId?: unknown;
  assetType?: unknown;
  displayName?: unknown;
  fullyQualifiedName?: unknown;
  description?: unknown;
  location?: unknown;
  sourceModifiedAt?: unknown;
  lastDiscoveredAt?: unknown;
  isDeleted?: unknown;
}

function toCatalogAsset(row: AssetRow): CatalogAsset {
  return {
    id: row.id,
    sourceId: toText(row.source_id),
    sourceDisplayName: toOptionalText(row.source?.displayName),
    sourceAssetId: toText(row.sourceAssetId),
    parentSourceAssetId: toOptionalText(row.parentSourceAssetId),
    assetType: toText(row.assetType),
    displayName: toText(row.displayName),
    fullyQualifiedName: toText(row.fullyQualifiedName),
    description: toOptionalText(row.description),
    location: toOptionalText(row.location),
    sourceModifiedAt: toDate(row.sourceModifiedAt),
    lastDiscoveredAt: toDate(row.lastDiscoveredAt),
    isDeleted: toBoolean(row.isDeleted, 'isDeleted'),
  };
}

function selectAssets(client: AppClient) {
  return client.data.CatalogAsset.select([
    'id',
    'source_id',
    'source.displayName',
    'sourceAssetId',
    'parentSourceAssetId',
    'assetType',
    'displayName',
    'fullyQualifiedName',
    'description',
    'location',
    'sourceModifiedAt',
    'lastDiscoveredAt',
    'isDeleted',
  ]);
}

export interface CatalogAssetFilter {
  /** Only the assets of this source. */
  sourceId?: string;
}

/** Catalogue assets by fully qualified name, optionally for one source. */
export function listCatalogAssets(
  filter: CatalogAssetFilter = {}
): Promise<Listing<CatalogAsset>> {
  return guarded('load the assets', async () => {
    const sourceId =
      filter.sourceId === undefined
        ? undefined
        : requireId('The source', filter.sourceId);
    const client = await getRayfinClient();
    const listing = await readAllPages((cursor) => {
      const selection = selectAssets(client);
      const query = (
        sourceId
          ? selection.where({ source_id: { eq: sourceId } })
          : selection
      )
        .orderBy({ fullyQualifiedName: 'asc' })
        .first(PAGE_SIZE);
      return (cursor ? query.after(cursor) : query).executePaginated();
    });
    return { ...listing, items: listing.items.map(toCatalogAsset) };
  });
}

/** One asset, or `null` when no asset has this identifier. */
export function getCatalogAsset(id: string): Promise<CatalogAsset | null> {
  return guarded('load the asset', async () => {
    const client = await getRayfinClient();
    const row = await selectAssets(client)
      .where({ id: { eq: requireId('The asset', id) } })
      .findFirst();
    return row ? toCatalogAsset(row) : null;
  });
}

/**
 * Records an asset found in a source. This is metadata about the asset: never
 * pass sampled data or a personal data value.
 */
export function createCatalogAsset(
  input: NewCatalogAsset
): Promise<CatalogAsset> {
  return guarded('save the asset', async () => {
    const parentSourceAssetId = optionalText(
      'Parent asset identifier',
      input.parentSourceAssetId,
      LIMITS.parentSourceAssetId
    );
    const description = optionalText(
      'Description',
      input.description,
      LIMITS.description
    );
    const location = optionalText('Location', input.location, LIMITS.location);
    const sourceModifiedAt = optionalDate(
      'Source modification date',
      input.sourceModifiedAt
    );

    const record = {
      source_id: requireId('The source', input.sourceId),
      sourceAssetId: requireText(
        'Asset identifier',
        input.sourceAssetId,
        LIMITS.sourceAssetId
      ),
      assetType: requireText('Asset type', input.assetType, LIMITS.assetType),
      displayName: requireText('Name', input.displayName, LIMITS.displayName),
      fullyQualifiedName: requireText(
        'Fully qualified name',
        input.fullyQualifiedName,
        LIMITS.fullyQualifiedName
      ),
      lastDiscoveredAt:
        input.lastDiscoveredAt === undefined
          ? new Date()
          : requireDate('Last discovered date', input.lastDiscoveredAt),
      isDeleted: false,
      ...(parentSourceAssetId ? { parentSourceAssetId } : {}),
      ...(description ? { description } : {}),
      ...(location ? { location } : {}),
      ...(sourceModifiedAt ? { sourceModifiedAt } : {}),
    };

    const client = await getRayfinClient();
    const created = await client.data.CatalogAsset.create(record);
    return toCatalogAsset({ ...record, ...created });
  });
}

/** Changes an asset and returns the stored record. */
export function updateCatalogAsset(
  id: string,
  changes: CatalogAssetChanges
): Promise<CatalogAsset> {
  return guarded('save the asset', async () => {
    const assetId = requireId('The asset', id);
    const parentSourceAssetId = optionalText(
      'Parent asset identifier',
      changes.parentSourceAssetId,
      LIMITS.parentSourceAssetId
    );
    const description = optionalText(
      'Description',
      changes.description,
      LIMITS.description
    );
    const location = optionalText(
      'Location',
      changes.location,
      LIMITS.location
    );
    const sourceModifiedAt = optionalDate(
      'Source modification date',
      changes.sourceModifiedAt
    );
    if (
      changes.isDeleted !== undefined &&
      typeof changes.isDeleted !== 'boolean'
    ) {
      throw new DataAccessError(
        'validation',
        'The deleted indicator must be true or false.'
      );
    }

    const patch = {
      ...(changes.assetType !== undefined && {
        assetType: requireText(
          'Asset type',
          changes.assetType,
          LIMITS.assetType
        ),
      }),
      ...(changes.displayName !== undefined && {
        displayName: requireText(
          'Name',
          changes.displayName,
          LIMITS.displayName
        ),
      }),
      ...(changes.fullyQualifiedName !== undefined && {
        fullyQualifiedName: requireText(
          'Fully qualified name',
          changes.fullyQualifiedName,
          LIMITS.fullyQualifiedName
        ),
      }),
      ...(changes.lastDiscoveredAt !== undefined && {
        lastDiscoveredAt: requireDate(
          'Last discovered date',
          changes.lastDiscoveredAt
        ),
      }),
      ...(changes.isDeleted !== undefined && { isDeleted: changes.isDeleted }),
      ...(parentSourceAssetId !== undefined && { parentSourceAssetId }),
      ...(description !== undefined && { description }),
      ...(location !== undefined && { location }),
      ...(sourceModifiedAt !== undefined && { sourceModifiedAt }),
    };
    if (Object.keys(patch).length === 0) {
      throw new DataAccessError('validation', 'There is nothing to change.');
    }

    const client = await getRayfinClient();
    await client.data.CatalogAsset.update({ id: assetId }, patch);
    const row = await selectAssets(client)
      .where({ id: { eq: assetId } })
      .findFirst();
    if (!row) {
      throw new DataAccessError('not-found', 'The asset no longer exists.');
    }
    return toCatalogAsset(row);
  });
}

/**
 * Removes an asset record. To record that an asset is no longer present in
 * its source, set `isDeleted` with `updateCatalogAsset` instead.
 */
export function deleteCatalogAsset(id: string): Promise<void> {
  return guarded('remove the asset', async () => {
    const client = await getRayfinClient();
    await client.data.CatalogAsset.delete({ id: requireId('The asset', id) });
  });
}