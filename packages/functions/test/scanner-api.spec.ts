import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import {
  POWER_BI_AUDIENCE,
  getScanResult,
  getScanStatus,
  isAllowedScannerUrl,
  resolveOperationUrl,
  submitWorkspaceScan,
  type ScannerClientOptions,
} from '../src/fabric-scanner/scanner-api.js';
import { ScriptedFetch, answer } from './scripted-fetch.js';

const TOKEN = 'synthetic-token-value';
const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const SCAN_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const BASE = 'https://api.powerbi.com/v1.0/myorg/admin/workspaces';

let http: ScriptedFetch;
let sleep: Mock<(milliseconds: number) => Promise<void>>;
let client: ScannerClientOptions;

beforeEach(() => {
  http = new ScriptedFetch();
  sleep = vi.fn<(milliseconds: number) => Promise<void>>(async () => {});
  client = { token: TOKEN, fetch: http.fetch, sleep };
});

describe('audience and hosts', () => {
  it('uses the Power BI API audience, not the Fabric one', () => {
    expect(POWER_BI_AUDIENCE).toBe('https://analysis.windows.net/powerbi/api');
  });

  it.each([
    `${BASE}/scanStatus/${SCAN_ID}`,
    'https://wabi-north-europe-redirect.analysis.windows.net/v1.0/myorg/x',
  ])('allows %s', (url) => {
    expect(isAllowedScannerUrl(url)).toBe(true);
  });

  it.each([
    'http://api.powerbi.com/v1.0/myorg/admin',
    'https://api.powerbi.com.example.invalid/v1.0',
    'https://example.invalid/api.powerbi.com',
    'https://analysis.windows.net.example.invalid/',
    'https://user:secret@api.powerbi.com/',
    'https://api.powerbi.com:8443/',
    'https://evilanalysis.windows.net/',
    '/relative',
    'not a url',
  ])('refuses %s', (url) => {
    expect(isAllowedScannerUrl(url)).toBe(false);
  });

  it('uses a Location header only for the same operation on the same scan', () => {
    const cluster = `https://wabi-north-europe-redirect.analysis.windows.net/v1.0/myorg/admin/workspaces/scanResult/${SCAN_ID}`;
    const documented = `${BASE}/scanResult/${SCAN_ID}`;

    expect(resolveOperationUrl('scanResult', SCAN_ID, cluster)).toBe(cluster);
    expect(resolveOperationUrl('scanResult', SCAN_ID, null)).toBe(documented);
    for (const location of [
      `https://example.invalid/v1.0/myorg/admin/workspaces/scanResult/${SCAN_ID}`,
      `${BASE}/scanResult/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee`,
      `${BASE}/scanStatus/${SCAN_ID}`,
      `${BASE}/scanResult/${SCAN_ID}?extra=1`,
      'nonsense',
    ]) {
      expect(resolveOperationUrl('scanResult', SCAN_ID, location)).toBe(
        documented
      );
    }
  });
});

describe('submitWorkspaceScan', () => {
  it('submits exactly one workspace and asks for no optional detail', async () => {
    http.then(
      answer(
        202,
        { id: SCAN_ID.toUpperCase(), status: 'NotStarted' },
        { location: `${BASE}/scanStatus/${SCAN_ID}` }
      )
    );

    const result = await submitWorkspaceScan(client, WORKSPACE_ID);

    expect(result).toEqual({
      ok: true,
      value: { scanId: SCAN_ID, status: 'NotStarted', errorCode: null },
      location: `${BASE}/scanStatus/${SCAN_ID}`,
    });
    expect(http.calls).toHaveLength(1);
    const [call] = http.calls;
    const url = new URL(call.url);
    expect(call.method).toBe('POST');
    expect(`${url.origin}${url.pathname}`).toBe(`${BASE}/getInfo`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lineage: 'false',
      datasourceDetails: 'false',
      datasetSchema: 'false',
      datasetExpressions: 'false',
      getArtifactUsers: 'false',
    });
    expect(call.body).toEqual({ workspaces: [WORKSPACE_ID] });
    expect(call.authorization).toBe(`Bearer ${TOKEN}`);
    expect(call.redirect).toBe('manual');
  });

  it.each([401, 403])('reports a refused identity for %i', async (status) => {
    http.then(
      answer(status, {
        error: {
          code: 'PowerBINotAuthorizedException',
          message: 'SENSITIVE detail from the service',
        },
      })
    );

    const result = await submitWorkspaceScan(client, WORKSPACE_ID);

    expect(result).toEqual({
      ok: false,
      code: 'NOT_AUTHORISED',
      status,
      providerErrorCode: 'PowerBINotAuthorizedException',
      retryAfterSeconds: null,
    });
    expect(JSON.stringify(result)).not.toContain('SENSITIVE');
    expect(http.calls).toHaveLength(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('waits as long as a short Retry-After says, then tries again', async () => {
    http.then(
      answer(429, undefined, { 'retry-after': '4' }),
      answer(202, { id: SCAN_ID, status: 'NotStarted' })
    );

    const result = await submitWorkspaceScan(client, WORKSPACE_ID);

    expect(result.ok).toBe(true);
    expect(sleep.mock.calls).toEqual([[4000]]);
    expect(http.calls).toHaveLength(2);
  });

  it('does not wait out a long Retry-After, and passes it on', async () => {
    http.then(answer(429, undefined, { 'retry-after': '120' }));

    const result = await submitWorkspaceScan(client, WORKSPACE_ID);

    expect(result).toMatchObject({
      ok: false,
      code: 'THROTTLED',
      status: 429,
      retryAfterSeconds: 120,
    });
    expect(sleep).not.toHaveBeenCalled();
    expect(http.calls).toHaveLength(1);
  });

  it('assumes a minute when throttled without a Retry-After', async () => {
    http.then(answer(429));
    expect(await submitWorkspaceScan(client, WORKSPACE_ID)).toMatchObject({
      code: 'THROTTLED',
      retryAfterSeconds: 60,
    });
    expect(http.calls).toHaveLength(1);
  });

  it('gives up after three throttled attempts', async () => {
    http.then(
      answer(429, undefined, { 'retry-after': '1' }),
      answer(429, undefined, { 'retry-after': '1' }),
      answer(429, undefined, { 'retry-after': '1' })
    );

    expect(await submitWorkspaceScan(client, WORKSPACE_ID)).toMatchObject({
      code: 'THROTTLED',
    });
    expect(http.calls).toHaveLength(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a submission after a server error', async () => {
    // Repeating it could start a second scan.
    http.then(answer(503));

    expect(await submitWorkspaceScan(client, WORKSPACE_ID)).toMatchObject({
      ok: false,
      code: 'PROVIDER_UNAVAILABLE',
      status: 503,
    });
    expect(http.calls).toHaveLength(1);
  });

  it('does not repeat a submission after a failed connection', async () => {
    http.then(new TypeError('fetch failed: SENSITIVE address'));

    const result = await submitWorkspaceScan(client, WORKSPACE_ID);

    expect(result).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', status: null });
    expect(JSON.stringify(result)).not.toContain('SENSITIVE');
    expect(http.calls).toHaveLength(1);
  });

  it('reports any other refusal as rejected', async () => {
    http.then(answer(400, { error: { code: 'InvalidRequest' } }));
    expect(await submitWorkspaceScan(client, WORKSPACE_ID)).toMatchObject({
      code: 'PROVIDER_REJECTED',
      status: 400,
      providerErrorCode: 'InvalidRequest',
    });
  });

  it.each([
    [{ status: 'NotStarted' }],
    [{ id: 'not-a-guid', status: 'NotStarted' }],
    [{ id: SCAN_ID }],
    [{ id: SCAN_ID, status: 'something with spaces' }],
    ['text'],
    [undefined],
  ])('does not accept the answer %j', async (body) => {
    http.then(answer(202, body));
    expect(await submitWorkspaceScan(client, WORKSPACE_ID)).toMatchObject({
      ok: false,
      code: 'INVALID_RESPONSE',
    });
  });

  it('drops an error code that is not in a plain form', async () => {
    http.then(answer(400, { error: { code: 'has spaces and <markup>' } }));
    expect(await submitWorkspaceScan(client, WORKSPACE_ID)).toMatchObject({
      providerErrorCode: null,
    });
  });
});

describe('getScanStatus', () => {
  it('asks for the status of the scan', async () => {
    http.then(answer(200, { id: SCAN_ID, status: 'Running' }));

    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      ok: true,
      value: { scanId: SCAN_ID, status: 'Running', errorCode: null },
    });
    expect(http.calls[0]).toMatchObject({
      method: 'GET',
      url: `${BASE}/scanStatus/${SCAN_ID}`,
      authorization: `Bearer ${TOKEN}`,
    });
  });

  it('passes on the error code of a failed scan', async () => {
    http.then(
      answer(200, {
        id: SCAN_ID,
        status: 'Failed',
        error: { code: 'ScanFailed', message: 'SENSITIVE' },
      })
    );
    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      value: { status: 'Failed', errorCode: 'ScanFailed' },
    });
  });

  it('retries a server error twice, with a pause, then gives up', async () => {
    http.then(answer(500), answer(502), answer(503));

    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      ok: false,
      code: 'PROVIDER_UNAVAILABLE',
      status: 503,
    });
    expect(http.calls).toHaveLength(3);
    expect(sleep.mock.calls).toEqual([[1000], [3000]]);
  });

  it('recovers when a retry succeeds', async () => {
    http.then(
      new TypeError('fetch failed'),
      answer(500),
      answer(200, { id: SCAN_ID, status: 'Succeeded' })
    );

    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      ok: true,
      value: { status: 'Succeeded' },
    });
    expect(http.calls).toHaveLength(3);
  });

  it('reports an unknown scan as not found, without retrying', async () => {
    http.then(answer(404));
    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
    expect(http.calls).toHaveLength(1);
  });

  it('does not accept the status of another scan', async () => {
    http.then(
      answer(200, {
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        status: 'Succeeded',
      })
    );
    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  });

  it('returns a Location header only when it points at an allowed host', async () => {
    http.then(
      answer(
        200,
        { id: SCAN_ID, status: 'Succeeded' },
        { location: 'https://example.invalid/steal' }
      )
    );
    expect(await getScanStatus(client, SCAN_ID)).toMatchObject({
      ok: true,
      location: null,
    });
  });
});

describe('getScanResult', () => {
  it('reads the result from the documented address', async () => {
    http.then(answer(200, { workspaces: [] }));

    expect(await getScanResult(client, SCAN_ID, null)).toMatchObject({
      ok: true,
      value: { workspaces: [] },
    });
    expect(http.calls[0].url).toBe(`${BASE}/scanResult/${SCAN_ID}`);
  });

  it('follows a redirect to a Power BI cluster and sends the token there', async () => {
    const cluster = `https://wabi-north-europe-redirect.analysis.windows.net/v1.0/myorg/admin/workspaces/scanResult/${SCAN_ID}`;
    http.then(
      answer(307, undefined, { location: cluster }),
      answer(200, { workspaces: [] })
    );

    expect((await getScanResult(client, SCAN_ID, null)).ok).toBe(true);
    expect(http.calls.map((call) => call.url)).toEqual([
      `${BASE}/scanResult/${SCAN_ID}`,
      cluster,
    ]);
    expect(http.calls[1].authorization).toBe(`Bearer ${TOKEN}`);
  });

  it('never sends the token to a host outside Power BI', async () => {
    http.then(
      answer(302, undefined, { location: 'https://example.invalid/collect' })
    );

    expect(await getScanResult(client, SCAN_ID, null)).toMatchObject({
      ok: false,
      code: 'INVALID_RESPONSE',
    });
    expect(http.calls.map((call) => call.url)).toEqual([
      `${BASE}/scanResult/${SCAN_ID}`,
    ]);
  });

  it('stops following redirects that do not end', async () => {
    const hop = { location: `${BASE}/scanResult/${SCAN_ID}` };
    http.then(
      answer(307, undefined, hop),
      answer(307, undefined, hop),
      answer(307, undefined, hop)
    );
    expect(await getScanResult(client, SCAN_ID, null)).toMatchObject({
      code: 'INVALID_RESPONSE',
    });
    expect(http.calls).toHaveLength(3);
  });

  it('reports a result that is gone as not found', async () => {
    http.then(answer(404, { error: { code: 'ScanResultNotFound' } }));
    expect(await getScanResult(client, SCAN_ID, null)).toMatchObject({
      code: 'NOT_FOUND',
      providerErrorCode: 'ScanResultNotFound',
    });
  });
});
