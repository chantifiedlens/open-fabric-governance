import type { ConnectionStatus } from '@rayfin-app/shared';

import { getRayfinClient, type AppClient } from '@/lib/rayfin-client';

import type {
  MetadataSource,
  MetadataSourceChanges,
  NewMetadataSource,
} from './catalogue.types';
import { DataAccessError, guarded } from './data-access-error';
import { FIELD_LIMITS } from './field-limits';
import { toDate, toOptionalText, toText } from './normalise';
import { PAGE_SIZE, readAllPages, type Listing } from './paging';
import {
  optionalDate,
  optionalText,
  requireId,
  requireText,
} from './validation';

const LIMITS = FIELD_LIMITS.MetadataSource;

const CONNECTION_STATUSES: readonly ConnectionStatus[] = [
  'not-tested',
  'connected',
  'failed',
  'disabled',
];

function requireConnectionStatus(value: unknown): ConnectionStatus {
  if (!CONNECTION_STATUSES.includes(value as ConnectionStatus)) {
    throw new DataAccessError(
      'validation',
      `Connection status must be one of: ${CONNECTION_STATUSES.join(', ')}.`
    );
  }
  return value as ConnectionStatus;
}

interface SourceRow {
  id: string;
  providerType?: unknown;
  displayName?: unknown;
  sourceIdentifier?: unknown;
  description?: unknown;
  connectionStatus?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastSuccessfulDiscoveryAt?: unknown;
}

function toMetadataSource(row: SourceRow): MetadataSource {
  return {
    id: row.id,
    providerType: toText(row.providerType),
    displayName: toText(row.displayName),
    sourceIdentifier: toText(row.sourceIdentifier),
    description: toOptionalText(row.description),
    connectionStatus: toText(row.connectionStatus),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
    lastSuccessfulDiscoveryAt: toDate(row.lastSuccessfulDiscoveryAt),
  };
}

function selectSources(client: AppClient) {
  return client.data.MetadataSource.select([
    'id',
    'providerType',
    'displayName',
    'sourceIdentifier',
    'description',
    'connectionStatus',
    'createdAt',
    'updatedAt',
    'lastSuccessfulDiscoveryAt',
  ]);
}

/** Every registered source, by name. */
export function listMetadataSources(): Promise<Listing<MetadataSource>> {
  return guarded('load the sources', async () => {
    const client = await getRayfinClient();
    const listing = await readAllPages((cursor) => {
      const query = selectSources(client)
        .orderBy({ displayName: 'asc' })
        .first(PAGE_SIZE);
      return (cursor ? query.after(cursor) : query).executePaginated();
    });
    return { ...listing, items: listing.items.map(toMetadataSource) };
  });
}

/** One source, or `null` when no source has this identifier. */
export function getMetadataSource(id: string): Promise<MetadataSource | null> {
  return guarded('load the source', async () => {
    const client = await getRayfinClient();
    const row = await selectSources(client)
      .where({ id: { eq: requireId('The source', id) } })
      .findFirst();
    return row ? toMetadataSource(row) : null;
  });
}

/**
 * Registers a source. `sourceIdentifier` identifies the source; it must never
 * be a credential, a connection string or a token.
 */
export function createMetadataSource(
  input: NewMetadataSource
): Promise<MetadataSource> {
  return guarded('save the source', async () => {
    const description = optionalText(
      'Description',
      input.description,
      LIMITS.description
    );
    const now = new Date();
    const record = {
      providerType: requireText(
        'Provider',
        input.providerType,
        LIMITS.providerType
      ),
      displayName: requireText('Name', input.displayName, LIMITS.displayName),
      sourceIdentifier: requireText(
        'Source identifier',
        input.sourceIdentifier,
        LIMITS.sourceIdentifier
      ),
      connectionStatus: requireConnectionStatus(
        input.connectionStatus ?? 'not-tested'
      ),
      createdAt: now,
      updatedAt: now,
      ...(description ? { description } : {}),
    };

    const client = await getRayfinClient();
    const created = await client.data.MetadataSource.create(record);
    return toMetadataSource({ ...record, ...created });
  });
}

/** Changes a source and returns the stored record. */
export function updateMetadataSource(
  id: string,
  changes: MetadataSourceChanges
): Promise<MetadataSource> {
  return guarded('save the source', async () => {
    const sourceId = requireId('The source', id);
    const description = optionalText(
      'Description',
      changes.description,
      LIMITS.description
    );
    const lastSuccessfulDiscoveryAt = optionalDate(
      'Last successful discovery',
      changes.lastSuccessfulDiscoveryAt
    );

    const patch = {
      updatedAt: new Date(),
      ...(changes.displayName !== undefined && {
        displayName: requireText(
          'Name',
          changes.displayName,
          LIMITS.displayName
        ),
      }),
      ...(changes.sourceIdentifier !== undefined && {
        sourceIdentifier: requireText(
          'Source identifier',
          changes.sourceIdentifier,
          LIMITS.sourceIdentifier
        ),
      }),
      ...(changes.connectionStatus !== undefined && {
        connectionStatus: requireConnectionStatus(changes.connectionStatus),
      }),
      ...(description !== undefined && { description }),
      ...(lastSuccessfulDiscoveryAt !== undefined && {
        lastSuccessfulDiscoveryAt,
      }),
    };

    const client = await getRayfinClient();
    await client.data.MetadataSource.update({ id: sourceId }, patch);
    const row = await selectSources(client)
      .where({ id: { eq: sourceId } })
      .findFirst();
    if (!row) {
      throw new DataAccessError('not-found', 'The source no longer exists.');
    }
    return toMetadataSource(row);
  });
}

/**
 * Removes a source. The database refuses while assets or scan runs still
 * refer to the source, so remove those first.
 */
export function deleteMetadataSource(id: string): Promise<void> {
  return guarded('remove the source', async () => {
    const client = await getRayfinClient();
    await client.data.MetadataSource.delete({
      id: requireId('The source', id),
    });
  });
}