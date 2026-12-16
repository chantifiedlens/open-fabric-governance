/**
 * Client for the Microsoft metadata scanning ("scanner") APIs.
 *
 * These are Power BI Admin APIs. They take a token for the Power BI API
 * audience, not for the Fabric REST API. The three calls are:
 *
 *   POST .../admin/workspaces/getInfo               start a scan
 *   GET  .../admin/workspaces/scanStatus/{scanId}   ask how far it is
 *   GET  .../admin/workspaces/scanResult/{scanId}   read the result
 *
 * Rules this client keeps:
 *
 * - One request at a time. Nothing here runs in parallel.
 * - The token is sent only to the Power BI API host or to a Power BI cluster
 *   host. A redirect or a `Location` header that points anywhere else is not
 *   followed.
 * - A scan asks for workspace and item metadata only: no lineage, no data
 *   source details, no semantic model schema, no expressions, no users.
 * - It waits and retries only when that is safe and short. Otherwise it
 *   reports the failure, with the time the service asked the caller to wait.
 * - It returns no response body of a failed call, only its status and the
 *   error code of the service.
 */
import { parseUuid } from './identifiers.js';

/** The audience of the token that the scanner APIs accept. */
export const POWER_BI_AUDIENCE = 'https://analysis.windows.net/powerbi/api';

const API_HOST = 'api.powerbi.com';
/** Power BI answers some calls from a regional cluster host. */
const CLUSTER_HOST_SUFFIX = '.analysis.windows.net';
const ADMIN_WORKSPACES_PATH = '/v1.0/myorg/admin/workspaces';

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;
const MAX_REDIRECTS = 2;
/** The longest wait that is spent inside one operation. */
const MAX_INLINE_WAIT_SECONDS = 10;
/** The wait reported when the service throttles without saying how long. */
const DEFAULT_RETRY_AFTER_SECONDS = 60;
const SERVER_ERROR_BACKOFF_SECONDS = [1, 3];

const ERROR_CODE = /^[A-Za-z0-9_.-]{1,64}$/;
const PROVIDER_STATUS = /^[A-Za-z]{1,32}$/;

export type ScannerFailureCode =
  | 'NOT_AUTHORISED'
  | 'NOT_FOUND'
  | 'THROTTLED'
  | 'PROVIDER_UNAVAILABLE'
  | 'PROVIDER_REJECTED'
  | 'INVALID_RESPONSE';

export interface ScannerFailure {
  ok: false;
  code: ScannerFailureCode;
  /** The HTTP status, when the service answered. */
  status: number | null;
  /** The error code of the service, when it sent one in a known form. */
  providerErrorCode: string | null;
  retryAfterSeconds: number | null;
}

export interface ScannerSuccess<T> {
  ok: true;
  value: T;
  /** The `Location` header, when it points at an allowed host. */
  location: string | null;
}

export type ScannerResponse<T> = ScannerSuccess<T> | ScannerFailure;

export interface ScanRequestState {
  scanId: string;
  /** `NotStarted`, `Running`, `Succeeded` or `Failed`, as the service says. */
  status: string;
  /** The error code of a failed scan, when the service sent one. */
  errorCode: string | null;
}

export interface ScannerClientOptions {
  /** A token for {@link POWER_BI_AUDIENCE}. It never leaves this module. */
  token: string;
  fetch: typeof fetch;
  /** Waits for the given time. Replaced in tests. */
  sleep: (milliseconds: number) => Promise<void>;
}

/**
 * True when a URL may receive the token: `https`, the Power BI API host or a
 * Power BI cluster host, the default port and no embedded credentials.
 */
export function isAllowedScannerUrl(candidate: string): boolean {
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return (
    url.protocol === 'https:' &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    (host === API_HOST || host.endsWith(CLUSTER_HOST_SUFFIX))
  );
}

function canonicalUrl(operation: 'scanStatus' | 'scanResult', scanId: string) {
  return `https://${API_HOST}${ADMIN_WORKSPACES_PATH}/${operation}/${scanId}`;
}

/**
 * Returns `location` when it is an allowed URL for exactly this operation on
 * exactly this scan, and the documented URL otherwise. A `Location` header is
 * a convenience, so anything unexpected in it is ignored rather than trusted.
 */
export function resolveOperationUrl(
  operation: 'scanStatus' | 'scanResult',
  scanId: string,
  location: string | null
): string {
  const fallback = canonicalUrl(operation, scanId);
  if (!location || !isAllowedScannerUrl(location)) return fallback;
  const url = new URL(location);
  const expectedPath =
    `${ADMIN_WORKSPACES_PATH}/${operation}/${scanId}`.toLowerCase();
  return url.pathname.toLowerCase() === expectedPath && url.search === ''
    ? location
    : fallback;
}

function retryAfterSeconds(response: Response): number | null {
  const header = response.headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(header);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The error code in a Power BI error body: `{ error: { code } }`. */
function providerErrorCode(body: unknown): string | null {
  if (!isRecord(body)) return null;
  const error = isRecord(body.error) ? body.error : body;
  const code = error.code;
  return typeof code === 'string' && ERROR_CODE.test(code) ? code : null;
}

function failure(
  code: ScannerFailureCode,
  status: number | null,
  detail: { providerErrorCode?: string | null; retryAfter?: number | null } = {}
): ScannerFailure {
  return {
    ok: false,
    code,
    status,
    providerErrorCode: detail.providerErrorCode ?? null,
    retryAfterSeconds: detail.retryAfter ?? null,
  };
}

/**
 * Sends one request, following redirects by hand so that the token is sent
 * again only to an allowed host.
 */
async function send(
  options: ScannerClientOptions,
  method: 'GET' | 'POST',
  target: string,
  body: string | undefined
): Promise<Response | null> {
  let url = target;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isAllowedScannerUrl(url)) return null;
    const response = await options.fetch(url, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${options.token}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body }),
    });
    if (response.status < 300 || response.status >= 400) return response;
    const next = response.headers.get('location');
    if (!next) return response;
    url = new URL(next, url).toString();
  }
  return null;
}

/**
 * Sends a request and classifies the answer.
 *
 * A `GET` is repeated after a throttling answer, a server error or a failed
 * connection. A `POST` is repeated after a throttling answer only: after any
 * other failure it is not known whether the service accepted the request,
 * and repeating it could start a second scan.
 */
async function request(
  options: ScannerClientOptions,
  method: 'GET' | 'POST',
  url: string,
  body?: string
): Promise<ScannerResponse<unknown>> {
  let last: ScannerFailure = failure('PROVIDER_UNAVAILABLE', null);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const isLastAttempt = attempt === MAX_ATTEMPTS;
    let response: Response | null;
    try {
      response = await send(options, method, url, body);
    } catch {
      // A failed or timed-out connection. The error may quote the URL; it is
      // not passed on.
      last = failure('PROVIDER_UNAVAILABLE', null);
      if (method === 'POST' || isLastAttempt) return last;
      await options.sleep(
        (SERVER_ERROR_BACKOFF_SECONDS[attempt - 1] ?? 3) * 1000
      );
      continue;
    }
    if (response === null) {
      // A redirect to a host that must not receive the token.
      return failure('INVALID_RESPONSE', null);
    }

    const status = response.status;
    if (status >= 200 && status < 300) {
      const location = response.headers.get('location');
      return {
        ok: true,
        value: await readJson(response),
        location: location && isAllowedScannerUrl(location) ? location : null,
      };
    }

    const code = providerErrorCode(await readJson(response));
    const wait = retryAfterSeconds(response);

    if (status === 401 || status === 403) {
      return failure('NOT_AUTHORISED', status, { providerErrorCode: code });
    }
    if (status === 404) {
      return failure('NOT_FOUND', status, { providerErrorCode: code });
    }
    if (status === 429) {
      last = failure('THROTTLED', status, {
        providerErrorCode: code,
        retryAfter: wait ?? DEFAULT_RETRY_AFTER_SECONDS,
      });
      if (isLastAttempt || wait === null || wait > MAX_INLINE_WAIT_SECONDS) {
        return last;
      }
      await options.sleep(wait * 1000);
      continue;
    }
    if (status >= 500) {
      last = failure('PROVIDER_UNAVAILABLE', status, {
        providerErrorCode: code,
        retryAfter: wait,
      });
      const backoff = wait ?? SERVER_ERROR_BACKOFF_SECONDS[attempt - 1] ?? 3;
      if (
        method === 'POST' ||
        isLastAttempt ||
        backoff > MAX_INLINE_WAIT_SECONDS
      ) {
        return last;
      }
      await options.sleep(backoff * 1000);
      continue;
    }
    return failure('PROVIDER_REJECTED', status, { providerErrorCode: code });
  }
  return last;
}

function toScanRequestState(
  body: unknown,
  expectedScanId?: string
): ScanRequestState | null {
  if (!isRecord(body)) return null;
  const scanId = parseUuid(body.id);
  const status = body.status;
  if (!scanId || typeof status !== 'string' || !PROVIDER_STATUS.test(status)) {
    return null;
  }
  if (expectedScanId !== undefined && scanId !== expectedScanId) return null;
  return { scanId, status, errorCode: providerErrorCode(body) };
}

/**
 * Starts a scan of exactly one workspace. Every optional kind of detail is
 * switched off explicitly, so that a change of default at the service cannot
 * widen what a scan collects.
 */
export async function submitWorkspaceScan(
  options: ScannerClientOptions,
  workspaceId: string
): Promise<ScannerResponse<ScanRequestState>> {
  const query = new URLSearchParams({
    lineage: 'false',
    datasourceDetails: 'false',
    datasetSchema: 'false',
    datasetExpressions: 'false',
    getArtifactUsers: 'false',
  });
  const response = await request(
    options,
    'POST',
    `https://${API_HOST}${ADMIN_WORKSPACES_PATH}/getInfo?${query.toString()}`,
    JSON.stringify({ workspaces: [workspaceId] })
  );
  if (!response.ok) return response;
  const state = toScanRequestState(response.value);
  return state
    ? { ok: true, value: state, location: response.location }
    : failure('INVALID_RESPONSE', null);
}

/** Asks the service how far a scan is. */
export async function getScanStatus(
  options: ScannerClientOptions,
  scanId: string
): Promise<ScannerResponse<ScanRequestState>> {
  const response = await request(
    options,
    'GET',
    resolveOperationUrl('scanStatus', scanId, null)
  );
  if (!response.ok) return response;
  const state = toScanRequestState(response.value, scanId);
  return state
    ? { ok: true, value: state, location: response.location }
    : failure('INVALID_RESPONSE', null);
}

/**
 * Reads the result of a scan that has succeeded. `location` is the header of
 * the status answer; it is used when it names this result on an allowed host.
 *
 * The value is the document as the service sent it. It must be mapped with
 * `mapScanResult` and must never be stored, logged or returned as it is.
 */
export async function getScanResult(
  options: ScannerClientOptions,
  scanId: string,
  location: string | null
): Promise<ScannerResponse<unknown>> {
  return request(
    options,
    'GET',
    resolveOperationUrl('scanResult', scanId, location)
  );
}
