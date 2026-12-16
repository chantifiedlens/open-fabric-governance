import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkWorkspaceScan,
  retrieveWorkspaceScan,
  startWorkspaceScan,
  type OperationContext,
} from '../src/fabric-scanner/scan-operations.js';
import { FakeCatalogue } from './fake-catalogue.js';
import {
  DATASET_ID,
  EXPECTED_ASSETS,
  REPORT_ID,
  WORKSPACE_ID,
  scanResult,
} from './fixtures/scan-result.js';
import { ScriptedFetch, answer } from './scripted-fetch.js';

const TOKEN = 'synthetic-token-value';
const USER_ID = 'synthetic-subject-identifier';
const SCAN_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const START = new Date('2030-06-01T08:00:00.000Z');

let catalogue: FakeCatalogue;
let http: ScriptedFetch;
let clock: Date;
let context: OperationContext;

/** Moves the clock of the test forward. */
function advance(milliseconds: number) {
  clock = new Date(clock.getTime() + milliseconds);
}

const accepted = (status = 'NotStarted') =>
  answer(202, { id: SCAN_ID, status });
const status = (value: string, extra: object = {}) =>
  answer(200, { id: SCAN_ID, status: value, ...extra });

/** Starts a scan that the service accepts, and returns its run identifier. */
async function startedScan(): Promise<string> {
  http.then(accepted());
  const started = await startWorkspaceScan(context, WORKSPACE_ID);
  if (!started.ok) throw new Error(`start failed: ${started.code}`);
  return started.scanRunId;
}

/** Runs a whole scan: start, succeed, retrieve. */
async function completedScan(result: unknown = scanResult()) {
  const scanRunId = await startedScan();
  http.then(status('Succeeded'), answer(200, result));
  const retrieved = await retrieveWorkspaceScan(context, scanRunId);
  return { scanRunId, retrieved };
}

beforeEach(() => {
  catalogue = new FakeCatalogue();
  http = new ScriptedFetch();
  clock = START;
  context = {
    data: catalogue.client,
    scanner: { token: TOKEN, fetch: http.fetch, sleep: vi.fn(async () => {}) },
    identityKind: 'user',
    userId: USER_ID,
    now: () => clock,
  };
});

describe('startWorkspaceScan', () => {
  it('registers the workspace, records a run and submits one workspace', async () => {
    http.then(accepted());

    const result = await startWorkspaceScan(
      context,
      WORKSPACE_ID.toUpperCase()
    );

    const [source] = catalogue.MetadataSource.rows;
    const [run] = catalogue.ScanRun.rows;
    expect(result).toEqual({
      ok: true,
      scanRunId: run.id,
      sourceId: source.id,
      status: 'running',
      providerStatus: 'NotStarted',
      identityKind: 'user',
    });
    expect(source).toMatchObject({
      providerType: 'microsoft-fabric',
      sourceIdentifier: WORKSPACE_ID,
      // The name is not known before a scan has answered.
      displayName: WORKSPACE_ID,
      connectionStatus: 'not-tested',
      createdAt: START.toISOString(),
    });
    expect(run).toMatchObject({
      source_id: source.id,
      scanMode: 'full',
      status: 'running',
      startedAt: START.toISOString(),
      assetsDiscovered: 0,
      assetsUpdated: 0,
      initiatedBy: USER_ID,
      providerScanId: SCAN_ID,
      providerStatus: 'NotStarted',
    });
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0].body).toEqual({ workspaces: [WORKSPACE_ID] });
  });

  it.each(['', 'my workspace', '1234', `${WORKSPACE_ID};drop`, null, 7])(
    'refuses the workspace ID %j without storing or sending anything',
    async (input) => {
      const result = await startWorkspaceScan(context, input);

      expect(result).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
      expect(http.calls).toEqual([]);
      expect(catalogue.dump()).toBe('[[],[],[]]');
    }
  );

  it('reuses the source of a workspace that was scanned before', async () => {
    await completedScan();
    advance(60_000);
    await startedScan();

    expect(catalogue.MetadataSource.rows).toHaveLength(1);
    expect(catalogue.ScanRun.rows).toHaveLength(2);
  });

  it('refuses a second scan of a workspace while one is running', async () => {
    const first = await startedScan();

    const second = await startWorkspaceScan(context, WORKSPACE_ID);

    expect(second).toMatchObject({
      ok: false,
      code: 'SCAN_IN_PROGRESS',
      scanRunId: first,
      runStatus: 'running',
    });
    expect(catalogue.ScanRun.rows).toHaveLength(1);
    expect(http.calls).toHaveLength(1);
  });

  it('closes a run that was left open for more than a day and starts anew', async () => {
    const stale = await startedScan();
    advance(25 * 60 * 60 * 1000);

    const fresh = await startedScan();

    expect(fresh).not.toBe(stale);
    expect(catalogue.ScanRun.get(stale)).toMatchObject({ status: 'failed' });
    expect(catalogue.ScanRun.get(fresh)).toMatchObject({ status: 'running' });
  });

  it.each([
    [401, 'user', 'must be a Fabric administrator'],
    [403, 'user', 'must be a Fabric administrator'],
    [
      403,
      'application',
      'Service principals can access read-only admin APIs',
    ],
    [403, 'unknown', 'is not allowed to use the read-only Admin APIs'],
  ] as const)(
    'records a refusal with %i for a %s identity and says what is missing',
    async (httpStatus, identityKind, advice) => {
      context.identityKind = identityKind;
      http.then(
        answer(httpStatus, {
          error: { code: 'PowerBINotAuthorizedException', message: 'SENSITIVE' },
        })
      );

      const result = await startWorkspaceScan(context, WORKSPACE_ID);

      const [run] = catalogue.ScanRun.rows;
      expect(result).toMatchObject({
        ok: false,
        code: 'NOT_AUTHORISED',
        scanRunId: run.id,
        runStatus: 'failed',
        identityKind,
      });
      expect(result.ok ? '' : result.message).toContain(advice);
      expect(run).toMatchObject({
        status: 'failed',
        completedAt: START.toISOString(),
      });
      expect(run.errorSummary).toContain(
        `(${httpStatus}, PowerBINotAuthorizedException)`
      );
      expect(run.providerScanId).toBeUndefined();
      expect(catalogue.MetadataSource.rows[0].connectionStatus).toBe('failed');
      expect(catalogue.dump()).not.toContain('SENSITIVE');
    }
  );

  it('records a throttled submission and says how long to wait', async () => {
    http.then(answer(429, undefined, { 'retry-after': '90' }));

    const result = await startWorkspaceScan(context, WORKSPACE_ID);

    expect(result).toMatchObject({
      ok: false,
      code: 'THROTTLED',
      retryAfterSeconds: 90,
      runStatus: 'failed',
      identityKind: null,
    });
    expect(catalogue.ScanRun.rows[0].status).toBe('failed');
    // Being throttled says nothing about the connection.
    expect(catalogue.MetadataSource.rows[0].connectionStatus).toBe(
      'not-tested'
    );
  });

  it('records a server error at submission as a failed run', async () => {
    http.then(answer(500));

    expect(await startWorkspaceScan(context, WORKSPACE_ID)).toMatchObject({
      ok: false,
      code: 'PROVIDER_UNAVAILABLE',
    });
    expect(catalogue.ScanRun.rows[0].status).toBe('failed');
    expect(http.calls).toHaveLength(1);
  });

  it('records a run without a person when the caller is not known', async () => {
    context.userId = null;
    await startedScan();
    expect(catalogue.ScanRun.rows[0].initiatedBy).toBeUndefined();
  });

  it('never returns or stores the token', async () => {
    const { retrieved } = await completedScan();
    expect(JSON.stringify(retrieved)).not.toContain(TOKEN);
    expect(catalogue.dump()).not.toContain(TOKEN);
  });
});

describe('checkWorkspaceScan', () => {
  it('follows the scan from not started to succeeded, one question at a time', async () => {
    const scanRunId = await startedScan();
    const seen: unknown[] = [];

    for (const value of ['NotStarted', 'Running', 'Succeeded']) {
      http.then(status(value));
      const result = await checkWorkspaceScan(context, scanRunId);
      seen.push(
        result.ok
          ? [result.status, result.providerStatus, result.resultsReady]
          : result.code
      );
    }

    expect(seen).toEqual([
      ['running', 'NotStarted', false],
      ['running', 'Running', false],
      // The scan has finished, but its result is not stored yet.
      ['running', 'Succeeded', true],
    ]);
    expect(catalogue.ScanRun.get(scanRunId)).toMatchObject({
      status: 'running',
      providerStatus: 'Succeeded',
    });
    // One submission and exactly one status question per check.
    expect(http.calls).toHaveLength(4);
    expect(catalogue.CatalogAsset.rows).toEqual([]);
  });

  it('records a scan that the service reports as failed', async () => {
    const scanRunId = await startedScan();
    http.then(status('Failed', { error: { code: 'ScanFailed' } }));
    advance(30_000);

    const result = await checkWorkspaceScan(context, scanRunId);

    expect(result).toMatchObject({
      ok: true,
      status: 'failed',
      providerStatus: 'Failed',
      resultsReady: false,
      errorSummary:
        'The scanning service reported that the scan failed (ScanFailed).',
    });
    expect(catalogue.ScanRun.get(scanRunId)).toMatchObject({
      status: 'failed',
      providerStatus: 'Failed',
      completedAt: clock.toISOString(),
    });
  });

  it('answers for a finished run without asking the service', async () => {
    const { scanRunId } = await completedScan();
    const before = http.calls.length;

    expect(await checkWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: true,
      status: 'succeeded',
      resultsReady: false,
      assetsDiscovered: EXPECTED_ASSETS,
    });
    expect(http.calls).toHaveLength(before);
  });

  it.each([
    [answer(429, undefined, { 'retry-after': '45' }), 'THROTTLED', 45],
    [answer(403), 'NOT_AUTHORISED', null],
  ] as const)(
    'leaves the run open when the service cannot be asked (%#)',
    async (response, code, retryAfterSeconds) => {
      const scanRunId = await startedScan();
      http.then(response);

      expect(await checkWorkspaceScan(context, scanRunId)).toMatchObject({
        ok: false,
        code,
        scanRunId,
        runStatus: 'running',
        retryAfterSeconds,
      });
      expect(catalogue.ScanRun.get(scanRunId).status).toBe('running');
    }
  );

  it('retries a server error within the check, then leaves the run open', async () => {
    const scanRunId = await startedScan();
    http.then(answer(500), answer(500), answer(500));

    expect(await checkWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'PROVIDER_UNAVAILABLE',
      runStatus: 'running',
    });
    expect(http.calls).toHaveLength(4);
    expect(catalogue.ScanRun.get(scanRunId).status).toBe('running');
  });

  it('ends a run that the service no longer knows', async () => {
    const scanRunId = await startedScan();
    http.then(answer(404));

    expect(await checkWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'RESULT_EXPIRED',
      runStatus: 'failed',
    });
    expect(catalogue.ScanRun.get(scanRunId).status).toBe('failed');
  });

  it('ends a run that is older than the lifetime of a result', async () => {
    const scanRunId = await startedScan();
    advance(24 * 60 * 60 * 1000 + 1);

    expect(await checkWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'RESULT_EXPIRED',
      runStatus: 'failed',
    });
    // The service was not asked: the answer could not be used any more.
    expect(http.calls).toHaveLength(1);
  });

  it('ends a run that was never submitted', async () => {
    const scanRunId = await startedScan();
    delete catalogue.ScanRun.get(scanRunId).providerScanId;

    expect(await checkWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'SCAN_FAILED',
      runStatus: 'failed',
    });
    expect(http.calls).toHaveLength(1);
  });

  it('refuses an identifier that is not one, and one that is unknown', async () => {
    expect(await checkWorkspaceScan(context, 'nonsense')).toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(
      await checkWorkspaceScan(context, 'cccccccc-0000-4000-8000-999999999999')
    ).toMatchObject({ code: 'NOT_FOUND' });
    expect(http.calls).toEqual([]);
  });
});

describe('retrieveWorkspaceScan', () => {
  it('stores the workspace and its items and completes the run', async () => {
    const scanRunId = await startedScan();
    http.then(status('Succeeded'), answer(200, scanResult()));
    advance(45_000);

    const result = await retrieveWorkspaceScan(context, scanRunId);

    expect(result).toEqual({
      ok: true,
      scanRunId,
      complete: true,
      status: 'succeeded',
      workspaceName: 'Synthetic workspace',
      assetsDiscovered: EXPECTED_ASSETS,
      assetsProcessed: EXPECTED_ASSETS,
      assetsCreated: EXPECTED_ASSETS,
      assetsUpdated: 0,
      itemsSkipped: 2,
      unsupportedCollections: [
        expect.objectContaining({ name: 'Lakehouse', count: 2 }),
      ],
    });

    const [source] = catalogue.MetadataSource.rows;
    expect(source).toMatchObject({
      displayName: 'Synthetic workspace',
      sourceIdentifier: WORKSPACE_ID,
      connectionStatus: 'connected',
      lastSuccessfulDiscoveryAt: clock.toISOString(),
    });
    expect(catalogue.ScanRun.get(scanRunId)).toMatchObject({
      status: 'succeeded',
      providerStatus: 'Succeeded',
      completedAt: clock.toISOString(),
      assetsDiscovered: EXPECTED_ASSETS,
      assetsUpdated: 0,
    });

    const assets = catalogue.CatalogAsset.rows;
    expect(assets).toHaveLength(EXPECTED_ASSETS);
    expect(assets[0]).toMatchObject({
      source_id: source.id,
      sourceAssetId: `workspace:${WORKSPACE_ID}`,
      assetType: 'workspace',
      displayName: 'Synthetic workspace',
      isDeleted: false,
      lastDiscoveredAt: START.toISOString(),
    });
    expect(assets[0].parentSourceAssetId).toBeUndefined();
    const report = assets.find(
      (asset) => asset.sourceAssetId === `item:${WORKSPACE_ID}:${REPORT_ID}`
    );
    expect(report).toMatchObject({
      source_id: source.id,
      parentSourceAssetId: `workspace:${WORKSPACE_ID}`,
      assetType: 'report',
      displayName: 'Synthetic report',
      fullyQualifiedName: 'Synthetic workspace/Synthetic report',
      description: 'Report description',
      location: 'Synthetic workspace',
      sourceModifiedAt: '2030-02-03T04:05:06.780Z',
    });
  });

  it('asks for the status first and for the result only after success', async () => {
    const scanRunId = await startedScan();
    http.then(status('Running'));

    expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'NOT_READY',
      runStatus: 'running',
    });
    expect(http.calls.map((call) => call.url.split('/').at(-2))).toEqual([
      'workspaces',
      'scanStatus',
    ]);
    expect(catalogue.CatalogAsset.rows).toEqual([]);
  });

  it('persists nothing that the allowlist does not name', async () => {
    await completedScan();

    const stored = catalogue.dump();
    expect(stored).not.toContain('SENSITIVE');
    expect(stored).not.toContain('example.invalid');
    expect(stored).not.toMatch(/expression|emailAddress|configuredBy|users/i);
    for (const asset of catalogue.CatalogAsset.rows) {
      expect(Object.keys(asset).sort()).toEqual(
        expect.arrayContaining(['assetType', 'displayName', 'sourceAssetId'])
      );
      for (const key of Object.keys(asset)) {
        expect([
          'id',
          'source_id',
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
        ]).toContain(key);
      }
    }
  });

  it('updates the same assets on a second scan instead of adding them again', async () => {
    const first = await completedScan();
    const idsAfterFirst = catalogue.CatalogAsset.rows.map((row) => row.id);
    advance(3_600_000);

    const second = await completedScan();

    expect(first.retrieved).toMatchObject({
      assetsCreated: EXPECTED_ASSETS,
      assetsUpdated: 0,
    });
    expect(second.retrieved).toMatchObject({
      ok: true,
      complete: true,
      assetsDiscovered: EXPECTED_ASSETS,
      assetsCreated: 0,
      assetsUpdated: EXPECTED_ASSETS,
    });
    expect(catalogue.CatalogAsset.rows.map((row) => row.id)).toEqual(
      idsAfterFirst
    );
    expect(catalogue.CatalogAsset.creates).toBe(EXPECTED_ASSETS);
    const identifiers = catalogue.CatalogAsset.rows.map(
      (row) => row.sourceAssetId
    );
    expect(new Set(identifiers).size).toBe(identifiers.length);
    for (const asset of catalogue.CatalogAsset.rows) {
      expect(asset.lastDiscoveredAt).toBe(clock.toISOString());
    }
    expect(catalogue.MetadataSource.rows).toHaveLength(1);
    expect(catalogue.ScanRun.get(second.scanRunId)).toMatchObject({
      assetsDiscovered: EXPECTED_ASSETS,
      assetsUpdated: EXPECTED_ASSETS,
    });
  });

  it('adds what is new and updates what has changed', async () => {
    await completedScan({
      workspaces: [
        {
          id: WORKSPACE_ID,
          name: 'Before',
          reports: [
            { id: REPORT_ID, name: 'Old name', description: 'Old text' },
          ],
        },
      ],
    });
    advance(3_600_000);

    const { retrieved } = await completedScan({
      workspaces: [
        {
          id: WORKSPACE_ID,
          name: 'After',
          reports: [{ id: REPORT_ID, name: 'New name' }],
          datasets: [{ id: DATASET_ID, name: 'New model' }],
        },
      ],
    });

    expect(retrieved).toMatchObject({
      assetsDiscovered: 3,
      assetsCreated: 1,
      assetsUpdated: 2,
    });
    expect(catalogue.MetadataSource.rows[0].displayName).toBe('After');
    const report = catalogue.CatalogAsset.rows.find((row) =>
      String(row.sourceAssetId).endsWith(REPORT_ID)
    );
    expect(report).toMatchObject({
      displayName: 'New name',
      fullyQualifiedName: 'After/New name',
      location: 'After',
      // The source no longer has a description, so it is cleared here too.
      description: null,
    });
  });

  it('keeps an asset that a later scan does not return, and does not mark it', async () => {
    await completedScan();
    advance(3_600_000);

    await completedScan({
      workspaces: [{ id: WORKSPACE_ID, name: 'Synthetic workspace' }],
    });

    expect(catalogue.CatalogAsset.rows).toHaveLength(EXPECTED_ASSETS);
    for (const asset of catalogue.CatalogAsset.rows) {
      expect(asset.isDeleted).toBe(false);
    }
  });

  it('stops when its time is used, says so, and continues on the next call', async () => {
    const scanRunId = await startedScan();
    // Every look at the clock costs a second, and storing may take four.
    context.now = () => {
      advance(1000);
      return clock;
    };

    http.then(status('Succeeded'), answer(200, scanResult()));
    const first = await retrieveWorkspaceScan(context, scanRunId, {
      storeBudgetMs: 4000,
    });

    expect(first).toMatchObject({ ok: true, complete: false, status: 'running' });
    const storedByFirst = catalogue.CatalogAsset.rows.length;
    expect(storedByFirst).toBeGreaterThan(0);
    expect(storedByFirst).toBeLessThan(EXPECTED_ASSETS);
    expect(first.ok && first.assetsProcessed).toBe(storedByFirst);
    expect(catalogue.ScanRun.get(scanRunId)).toMatchObject({
      status: 'running',
      assetsDiscovered: storedByFirst,
    });

    http.then(status('Succeeded'), answer(200, scanResult()));
    const second = await retrieveWorkspaceScan(context, scanRunId, {
      storeBudgetMs: 60_000,
    });

    expect(second).toMatchObject({
      ok: true,
      complete: true,
      status: 'succeeded',
      assetsDiscovered: EXPECTED_ASSETS,
      assetsCreated: EXPECTED_ASSETS,
      assetsUpdated: 0,
    });
    // Nothing was stored twice.
    expect(catalogue.CatalogAsset.rows).toHaveLength(EXPECTED_ASSETS);
    expect(catalogue.CatalogAsset.creates).toBe(EXPECTED_ASSETS);
    expect(catalogue.CatalogAsset.updates).toBe(0);
  });

  it('answers from the record when the result was already stored', async () => {
    const { scanRunId } = await completedScan();
    const calls = http.calls.length;
    const writes = catalogue.CatalogAsset.creates;

    expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: true,
      complete: true,
      status: 'succeeded',
      workspaceName: 'Synthetic workspace',
      assetsDiscovered: EXPECTED_ASSETS,
      assetsCreated: EXPECTED_ASSETS,
    });
    expect(http.calls).toHaveLength(calls);
    expect(catalogue.CatalogAsset.creates).toBe(writes);
  });

  it('fails the run when the result holds no such workspace', async () => {
    const scanRunId = await startedScan();
    http.then(status('Succeeded'), answer(200, { workspaces: [] }));

    expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'WORKSPACE_NOT_RETURNED',
      runStatus: 'failed',
    });
    expect(catalogue.ScanRun.get(scanRunId).status).toBe('failed');
    expect(catalogue.MetadataSource.rows[0].connectionStatus).toBe('failed');
    expect(catalogue.CatalogAsset.rows).toEqual([]);
  });

  it('fails the run when the result has expired', async () => {
    const scanRunId = await startedScan();
    http.then(status('Succeeded'), answer(404));

    expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'RESULT_EXPIRED',
      runStatus: 'failed',
    });
    expect(catalogue.ScanRun.get(scanRunId).status).toBe('failed');
  });

  it('records a scan that failed at the service', async () => {
    const scanRunId = await startedScan();
    http.then(status('Failed'));

    expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'SCAN_FAILED',
      runStatus: 'failed',
    });
    expect(http.calls).toHaveLength(2);
  });

  it.each([
    [answer(429, undefined, { 'retry-after': '30' }), 'THROTTLED'],
    [answer(401), 'NOT_AUTHORISED'],
  ] as const)(
    'leaves the run open when the result cannot be read yet (%#)',
    async (response, code) => {
      const scanRunId = await startedScan();
      http.then(status('Succeeded'), response);

      expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
        ok: false,
        code,
        runStatus: 'running',
      });
      expect(catalogue.ScanRun.get(scanRunId).status).toBe('running');
      expect(catalogue.CatalogAsset.rows).toEqual([]);
    }
  );

  it('does not retrieve a run that has failed', async () => {
    http.then(answer(403));
    const started = await startWorkspaceScan(context, WORKSPACE_ID);
    const scanRunId = started.ok ? '' : (started.scanRunId as string);

    expect(await retrieveWorkspaceScan(context, scanRunId)).toMatchObject({
      ok: false,
      code: 'SCAN_FAILED',
      runStatus: 'failed',
    });
    expect(http.calls).toHaveLength(1);
  });

  it('reads the result from the address the status answer names', async () => {
    const scanRunId = await startedScan();
    const cluster = `https://wabi-north-europe-redirect.analysis.windows.net/v1.0/myorg/admin/workspaces/scanResult/${SCAN_ID}`;
    http.then(
      answer(
        200,
        { id: SCAN_ID, status: 'Succeeded' },
        { location: cluster }
      ),
      answer(200, scanResult())
    );

    await retrieveWorkspaceScan(context, scanRunId);

    expect(http.calls.at(-1)?.url).toBe(cluster);
  });
});
