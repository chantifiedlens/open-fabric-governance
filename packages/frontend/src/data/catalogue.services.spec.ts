import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeDatabase } from '@/test/fake-data-api';

const { getRayfinClient } = vi.hoisted(() => ({ getRayfinClient: vi.fn() }));

vi.mock('@/lib/rayfin-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rayfin-client')>()),
  getRayfinClient,
}));

import {
  DataAccessError,
  FIELD_LIMITS,
  createCatalogAsset,
  createMetadataSource,
  createScanRun,
  deleteCatalogAsset,
  deleteMetadataSource,
  deleteScanRun,
  describeDataError,
  getCatalogAsset,
  getMetadataSource,
  getScanRun,
  listCatalogAssets,
  listMetadataSources,
  listScanRuns,
  updateCatalogAsset,
  updateMetadataSource,
  updateScanRun,
} from '@/data';
import { MissingRayfinConfigError } from '@/lib/rayfin-client';

import { readAllPages } from './paging';

const CREATED_AT = new Date('2030-01-15T09:00:00.000Z');
const LATER = new Date('2030-01-15T10:30:00.000Z');
const UNKNOWN_ID = '00000000-0000-4000-8000-999999999999';

let database: FakeDatabase;

async function expectRejection(
  operation: Promise<unknown>
): Promise<DataAccessError> {
  const error = await operation.then(
    () => undefined,
    (reason: unknown) => reason
  );
  expect(error).toBeInstanceOf(DataAccessError);
  return error as DataAccessError;
}

function fabricSource(displayName = 'Synthetic tenant') {
  return createMetadataSource({
    providerType: 'microsoft-fabric',
    displayName,
    sourceIdentifier: '00000000-0000-0000-0000-000000000000',
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(CREATED_AT);
  database = new FakeDatabase();
  getRayfinClient.mockReset();
  getRayfinClient.mockResolvedValue({ data: database });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('metadata sources', () => {
  it('creates a source with defaults and returns the normalised record', async () => {
    const source = await createMetadataSource({
      providerType: 'microsoft-fabric',
      displayName: '  Synthetic tenant  ',
      sourceIdentifier: '00000000-0000-0000-0000-000000000000',
      description: '   ',
    });

    expect(source).toEqual({
      id: expect.any(String),
      providerType: 'microsoft-fabric',
      displayName: 'Synthetic tenant',
      sourceIdentifier: '00000000-0000-0000-0000-000000000000',
      description: null,
      connectionStatus: 'not-tested',
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      lastSuccessfulDiscoveryAt: null,
    });
    // An empty optional value is left out of the request, not sent as text.
    expect(database.requests[0]?.detail).not.toHaveProperty('description');
  });

  it('reads a stored source back, singly and in the list', async () => {
    const created = await fabricSource();

    expect(await getMetadataSource(created.id)).toEqual(created);
    expect(await listMetadataSources()).toEqual({
      items: [created],
      truncated: false,
    });
  });

  it('returns null for a source that does not exist', async () => {
    expect(await getMetadataSource(UNKNOWN_ID)).toBeNull();
  });

  it('updates a source and returns what is stored', async () => {
    const created = await fabricSource();
    await updateMetadataSource(created.id, { description: 'First note' });
    vi.setSystemTime(LATER);

    const updated = await updateMetadataSource(created.id, {
      displayName: 'Renamed tenant',
      connectionStatus: 'connected',
      description: null,
      lastSuccessfulDiscoveryAt: LATER,
    });

    expect(updated).toEqual({
      ...created,
      displayName: 'Renamed tenant',
      connectionStatus: 'connected',
      description: null,
      updatedAt: LATER,
      lastSuccessfulDiscoveryAt: LATER,
    });
    expect(await getMetadataSource(created.id)).toEqual(updated);
  });

  it('sends only the fields that change, plus the update time', async () => {
    const created = await fabricSource();
    await updateMetadataSource(created.id, { connectionStatus: 'failed' });

    const update = database.requests.find(
      (request) => request.operation === 'update'
    );
    expect(update?.detail).toEqual({
      where: { id: created.id },
      patch: { connectionStatus: 'failed', updatedAt: CREATED_AT },
    });
  });

  it('deletes a source so that it can no longer be read', async () => {
    const created = await fabricSource();
    await deleteMetadataSource(created.id);

    expect(await getMetadataSource(created.id)).toBeNull();
    expect((await listMetadataSources()).items).toEqual([]);
  });

  it('lists sources by name', async () => {
    await fabricSource('Zeta');
    await fabricSource('Alpha');

    const { items } = await listMetadataSources();
    expect(items.map((source) => source.displayName)).toEqual([
      'Alpha',
      'Zeta',
    ]);
  });

  it.each([
    ['a missing name', { displayName: '   ' }, 'Name is required.'],
    [
      'a name that is too long',
      { displayName: 'x'.repeat(FIELD_LIMITS.MetadataSource.displayName + 1) },
      'Name must be 200 characters or fewer.',
    ],
    [
      'an unknown connection status',
      { connectionStatus: 'maybe' },
      'Connection status must be one of: not-tested, connected, failed, disabled.',
    ],
  ])('refuses %s before sending anything', async (_case, override, message) => {
    const error = await expectRejection(
      createMetadataSource({
        providerType: 'microsoft-fabric',
        displayName: 'Synthetic tenant',
        sourceIdentifier: '00000000-0000-0000-0000-000000000000',
        ...(override as object),
      })
    );

    expect(error.kind).toBe('validation');
    expect(error.message).toBe(message);
    expect(database.requests).toEqual([]);
  });

  it('refuses an identifier that is not a record identifier', async () => {
    const error = await expectRejection(
      updateMetadataSource('not-an-id', { displayName: 'Anything' })
    );
    expect(error.kind).toBe('validation');
    expect(database.requests).toEqual([]);
  });
});

describe('catalogue assets', () => {
  async function lakehouse(sourceId: string, name = 'Sales') {
    return createCatalogAsset({
      sourceId,
      sourceAssetId: `synthetic-${name.toLowerCase()}`,
      parentSourceAssetId: 'synthetic-workspace',
      assetType: 'lakehouse',
      displayName: name,
      fullyQualifiedName: `Synthetic workspace/${name}`,
      location: 'Synthetic workspace',
    });
  }

  it('creates an asset that is present and discovered now', async () => {
    const source = await fabricSource();
    const asset = await lakehouse(source.id);

    expect(asset).toEqual({
      id: expect.any(String),
      sourceId: source.id,
      sourceDisplayName: null,
      sourceAssetId: 'synthetic-sales',
      parentSourceAssetId: 'synthetic-workspace',
      assetType: 'lakehouse',
      displayName: 'Sales',
      fullyQualifiedName: 'Synthetic workspace/Sales',
      description: null,
      location: 'Synthetic workspace',
      sourceModifiedAt: null,
      lastDiscoveredAt: CREATED_AT,
      isDeleted: false,
    });
  });

  it('reads an asset back together with the name of its source', async () => {
    const source = await fabricSource('Synthetic tenant');
    const created = await lakehouse(source.id);

    const stored = await getCatalogAsset(created.id);
    expect(stored).toEqual({
      ...created,
      sourceDisplayName: 'Synthetic tenant',
    });
    // The service returned a boolean as text; the app sees a boolean.
    expect(database.CatalogAsset.rows[0]?.isDeleted).toBe('false');
    expect(stored?.isDeleted).toBe(false);
  });

  it('lists only the assets of the requested source', async () => {
    const first = await fabricSource('First');
    const second = await fabricSource('Second');
    await lakehouse(first.id, 'Sales');
    await lakehouse(second.id, 'Finance');
    await lakehouse(second.id, 'Audit');

    const all = await listCatalogAssets();
    expect(all.items.map((asset) => asset.displayName)).toEqual([
      'Audit',
      'Finance',
      'Sales',
    ]);

    const ofSecond = await listCatalogAssets({ sourceId: second.id });
    expect(
      ofSecond.items.map((asset) => [
        asset.displayName,
        asset.sourceDisplayName,
      ])
    ).toEqual([
      ['Audit', 'Second'],
      ['Finance', 'Second'],
    ]);
    expect(database.requests.at(-1)?.detail).toMatchObject({
      filter: { source_id: { eq: second.id } },
    });
  });

  it('updates an asset, including marking it as no longer present', async () => {
    const source = await fabricSource();
    const created = await lakehouse(source.id);

    const updated = await updateCatalogAsset(created.id, {
      displayName: 'Sales (renamed)',
      description: 'Synthetic description',
      location: null,
      isDeleted: true,
      lastDiscoveredAt: LATER,
    });

    expect(updated).toMatchObject({
      id: created.id,
      displayName: 'Sales (renamed)',
      description: 'Synthetic description',
      location: null,
      isDeleted: true,
      lastDiscoveredAt: LATER,
      // Untouched fields keep their values.
      parentSourceAssetId: 'synthetic-workspace',
      fullyQualifiedName: 'Synthetic workspace/Sales',
    });
    expect(await getCatalogAsset(created.id)).toEqual(updated);
  });

  it('deletes an asset and leaves the others in place', async () => {
    const source = await fabricSource();
    const removed = await lakehouse(source.id, 'Sales');
    const kept = await lakehouse(source.id, 'Finance');

    await deleteCatalogAsset(removed.id);

    expect(await getCatalogAsset(removed.id)).toBeNull();
    expect((await listCatalogAssets()).items.map((asset) => asset.id)).toEqual(
      [kept.id]
    );
  });

  it('refuses an asset without a valid source', async () => {
    const error = await expectRejection(lakehouse('not-an-id'));
    expect(error.kind).toBe('validation');
    expect(database.requests).toEqual([]);
  });

  it('refuses an update that changes nothing', async () => {
    const source = await fabricSource();
    const created = await lakehouse(source.id);
    const before = database.requests.length;

    const error = await expectRejection(updateCatalogAsset(created.id, {}));
    expect(error.kind).toBe('validation');
    expect(database.requests).toHaveLength(before);
  });

  it('rejects a stored value that is not a boolean', async () => {
    const source = await fabricSource();
    const created = await lakehouse(source.id);
    database.CatalogAsset.rows[0]!.isDeleted = 'perhaps';

    const error = await expectRejection(getCatalogAsset(created.id));
    expect(error.kind).toBe('invalid-response');
  });
});

describe('scan runs', () => {
  it('records a new run as queued, with nothing discovered yet', async () => {
    const source = await fabricSource();
    const run = await createScanRun({
      sourceId: source.id,
      scanMode: 'full',
      initiatedBy: 'synthetic-process',
    });

    expect(run).toEqual({
      id: expect.any(String),
      sourceId: source.id,
      sourceDisplayName: null,
      scanMode: 'full',
      status: 'queued',
      startedAt: CREATED_AT,
      completedAt: null,
      assetsDiscovered: 0,
      assetsUpdated: 0,
      errorSummary: null,
      initiatedBy: 'synthetic-process',
      providerScanId: null,
      providerStatus: null,
    });
  });

  it('records the outcome of a run and reads it back', async () => {
    const source = await fabricSource('Synthetic tenant');
    const run = await createScanRun({ sourceId: source.id, scanMode: 'full' });

    const finished = await updateScanRun(run.id, {
      status: 'succeeded',
      completedAt: LATER,
      assetsDiscovered: 12,
      assetsUpdated: 3,
    });

    expect(finished).toEqual({
      ...run,
      sourceDisplayName: 'Synthetic tenant',
      status: 'succeeded',
      completedAt: LATER,
      assetsDiscovered: 12,
      assetsUpdated: 3,
    });
    expect(await getScanRun(run.id)).toEqual(finished);
  });

  it('lists runs most recent first, and by source', async () => {
    const first = await fabricSource('First');
    const second = await fabricSource('Second');
    const early = await createScanRun({
      sourceId: first.id,
      scanMode: 'full',
    });
    vi.setSystemTime(LATER);
    const late = await createScanRun({
      sourceId: second.id,
      scanMode: 'incremental',
    });

    expect((await listScanRuns()).items.map((run) => run.id)).toEqual([
      late.id,
      early.id,
    ]);
    expect(
      (await listScanRuns({ sourceId: first.id })).items.map((run) => run.id)
    ).toEqual([early.id]);
  });

  it('deletes a run so that it can no longer be read', async () => {
    const source = await fabricSource();
    const run = await createScanRun({ sourceId: source.id, scanMode: 'full' });

    await deleteScanRun(run.id);

    expect(await getScanRun(run.id)).toBeNull();
    expect((await listScanRuns()).items).toEqual([]);
  });

  it.each([
    [{ assetsDiscovered: -1 }, 'Assets discovered must be a whole number of zero or more.'],
    [{ assetsUpdated: 1.5 }, 'Assets updated must be a whole number of zero or more.'],
    [
      { status: 'exploded' },
      'Scan status must be one of: queued, running, succeeded, failed, cancelled.',
    ],
    [
      { errorSummary: 'x'.repeat(FIELD_LIMITS.ScanRun.errorSummary + 1) },
      'Error summary must be 2000 characters or fewer.',
    ],
  ])('refuses the change %j', async (changes, message) => {
    const source = await fabricSource();
    const run = await createScanRun({ sourceId: source.id, scanMode: 'full' });
    const before = database.requests.length;

    const error = await expectRejection(
      updateScanRun(run.id, changes as Parameters<typeof updateScanRun>[1])
    );

    expect(error.kind).toBe('validation');
    expect(error.message).toBe(message);
    expect(database.requests).toHaveLength(before);
  });

  it('refuses an unknown scan mode', async () => {
    const source = await fabricSource();
    const error = await expectRejection(
      createScanRun({
        sourceId: source.id,
        scanMode: 'sideways' as 'full',
      })
    );
    expect(error.message).toBe('Scan mode must be one of: full, incremental.');
  });
});

describe('relationships', () => {
  it('ties assets and runs to their own source only', async () => {
    const first = await fabricSource('First');
    const second = await fabricSource('Second');
    const asset = await createCatalogAsset({
      sourceId: first.id,
      sourceAssetId: 'synthetic-item',
      assetType: 'warehouse',
      displayName: 'Synthetic item',
      fullyQualifiedName: 'Synthetic item',
    });
    const run = await createScanRun({ sourceId: first.id, scanMode: 'full' });

    expect((await getCatalogAsset(asset.id))?.sourceDisplayName).toBe('First');
    expect((await getScanRun(run.id))?.sourceDisplayName).toBe('First');
    expect((await listCatalogAssets({ sourceId: second.id })).items).toEqual(
      []
    );
    expect((await listScanRuns({ sourceId: second.id })).items).toEqual([]);
  });

  it('keeps a source that assets or scan runs still refer to', async () => {
    const source = await fabricSource();
    const asset = await createCatalogAsset({
      sourceId: source.id,
      sourceAssetId: 'synthetic-item',
      assetType: 'warehouse',
      displayName: 'Synthetic item',
      fullyQualifiedName: 'Synthetic item',
    });

    const error = await expectRejection(deleteMetadataSource(source.id));

    expect(error.kind).toBe('conflict');
    expect(error.message).toBe(
      'Could not remove the source. The data service refused the change because of a link between records: other records still refer to this one, or it refers to a record that does not exist.'
    );
    expect(await getMetadataSource(source.id)).not.toBeNull();

    // Once the dependent record is gone, the source can be removed.
    await deleteCatalogAsset(asset.id);
    await deleteMetadataSource(source.id);
    expect(await getMetadataSource(source.id)).toBeNull();
  });

  it('refuses an asset or a scan run for a source that does not exist', async () => {
    const asset = await expectRejection(
      createCatalogAsset({
        sourceId: UNKNOWN_ID,
        sourceAssetId: 'synthetic-item',
        assetType: 'warehouse',
        displayName: 'Synthetic item',
        fullyQualifiedName: 'Synthetic item',
      })
    );
    const run = await expectRejection(
      createScanRun({ sourceId: UNKNOWN_ID, scanMode: 'full' })
    );

    expect(asset.kind).toBe('conflict');
    expect(run.kind).toBe('conflict');
    expect((await listCatalogAssets()).items).toEqual([]);
    expect((await listScanRuns()).items).toEqual([]);
  });

  it('follows a renamed source', async () => {
    const source = await fabricSource('Before');
    const asset = await createCatalogAsset({
      sourceId: source.id,
      sourceAssetId: 'synthetic-item',
      assetType: 'warehouse',
      displayName: 'Synthetic item',
      fullyQualifiedName: 'Synthetic item',
    });

    await updateMetadataSource(source.id, { displayName: 'After' });

    expect((await getCatalogAsset(asset.id))?.sourceDisplayName).toBe('After');
  });
});

describe('paging', () => {
  it('reads every page of a long list', async () => {
    for (let index = 0; index < 250; index += 1) {
      await fabricSource(`Source ${String(index).padStart(3, '0')}`);
    }
    database.requests.length = 0;

    const listing = await listMetadataSources();

    expect(listing.items).toHaveLength(250);
    expect(listing.truncated).toBe(false);
    expect(
      database.requests.map(
        (request) => (request.detail as { after: number }).after
      )
    ).toEqual([0, 100, 200]);
  });

  it('stops at its ceiling and says that more exists', async () => {
    const fetchPage = vi.fn(async (cursor: string | undefined) => {
      const start = Number(cursor ?? 0);
      return {
        items: Array.from({ length: 10 }, (_, index) => start + index),
        hasNextPage: true,
        endCursor: String(start + 10),
      };
    });

    const listing = await readAllPages(fetchPage, 25);

    expect(listing.items).toHaveLength(25);
    expect(listing.truncated).toBe(true);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('does not request the same page twice when no cursor is returned', async () => {
    const fetchPage = vi.fn(async () => ({
      items: [1, 2],
      hasNextPage: true,
      endCursor: null,
    }));

    expect(await readAllPages(fetchPage)).toEqual({
      items: [1, 2],
      truncated: false,
    });
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});

describe('failures', () => {
  it.each([
    ['configuration', new MissingRayfinConfigError(['apiUrl'])],
    ['unauthorised', Object.assign(new Error('rejected'), { name: 'AuthError' })],
    [
      'unauthorised',
      Object.assign(new Error('rejected'), {
        name: 'NetworkError',
        status: 403,
      }),
    ],
    ['unauthorised', new Error('GraphQL errors: Unauthorized')],
    ['network', new TypeError('Failed to fetch')],
    [
      'network',
      Object.assign(new Error('no answer'), { name: 'NetworkError' }),
    ],
    // An answer with a status means the service was reached.
    [
      'unknown',
      Object.assign(new Error('server error'), {
        name: 'NetworkError',
        status: 500,
      }),
    ],
    [
      'app-identity',
      Object.assign(new Error('WorkloadException'), {
        name: 'NetworkError',
        status: 400,
        workload: {
          subErrorCode: 'GenericConnectionCustomAudienceRequiresItemIdentity',
        },
      }),
    ],
    [
      'conflict',
      new Error(
        'GraphQL errors: Cannot complete this operation because other items depend on this record. Remove the dependent items first.'
      ),
    ],
    [
      'rejected',
      new Error(
        'GraphQL errors: The value provided does not meet the required constraints.'
      ),
    ],
    ['unknown', new Error('GraphQL errors: something else')],
    ['unknown', 'a thrown string'],
  ] as const)('reports a %s failure', async (kind, failure) => {
    database.failure = failure;

    const error = await expectRejection(listMetadataSources());

    expect(error.kind).toBe(kind);
    expect(error.cause).toBe(failure);
    expect(error.message).toMatch(/^Could not load the sources\. /);
  });

  it('reports a client that cannot be configured', async () => {
    getRayfinClient.mockRejectedValue(
      new MissingRayfinConfigError(['publishableKey'])
    );

    const error = await expectRejection(listCatalogAssets());
    expect(error.kind).toBe('configuration');
  });

  it('keeps the detail of a service failure out of the message', async () => {
    database.failure = new Error(
      'GraphQL errors: Invalid object name dbo.CatalogAssets at https://example.invalid/graphql'
    );

    const error = await expectRejection(listCatalogAssets());

    expect(error.message).toBe(
      'Could not load the assets. The data service could not complete the request. Try again.'
    );
    expect(describeDataError(error)).toBe(error.message);
  });

  it('describes an unexpected error without repeating it', () => {
    expect(describeDataError(new Error('internal detail'))).toBe(
      'The data service could not complete the request. Try again.'
    );
  });

  it('applies to every operation', async () => {
    const source = await fabricSource();
    database.failure = new TypeError('Failed to fetch');

    for (const operation of [
      () => getMetadataSource(source.id),
      () => fabricSource(),
      () => updateMetadataSource(source.id, { displayName: 'Other' }),
      () => deleteMetadataSource(source.id),
      () => listScanRuns(),
      () => deleteScanRun(source.id),
      () => deleteCatalogAsset(source.id),
    ]) {
      const error = await expectRejection(operation());
      expect(error.kind).toBe('network');
    }
  });
});