/**
 * What the scan operations return to the browser.
 *
 * Every operation answers with one of two shapes: a success, or a failure
 * with a code the app can act on and a message that is safe to show. Nothing
 * here carries a token, a response of the scanning service, or a value read
 * from a source.
 */

export type ScanFailureCode =
  /** The request was not valid. Nothing was sent or stored. */
  | 'INVALID_INPUT'
  /** A scan of this workspace is already running. `scanRunId` names it. */
  | 'SCAN_IN_PROGRESS'
  /** No scan run has this identifier. */
  | 'NOT_FOUND'
  /** The scanning service refused the identity that the app runs as. */
  | 'NOT_AUTHORISED'
  /** The scanning service asked the app to wait. See `retryAfterSeconds`. */
  | 'THROTTLED'
  /** The scanning service did not answer, or answered with a server error. */
  | 'PROVIDER_UNAVAILABLE'
  /** The scanning service rejected the request for another reason. */
  | 'PROVIDER_REJECTED'
  /** The scanning service reported that the scan failed. */
  | 'SCAN_FAILED'
  /** The scan or its result is no longer available from the service. */
  | 'RESULT_EXPIRED'
  /** The result holds no metadata for the requested workspace. */
  | 'WORKSPACE_NOT_RETURNED'
  /** The result was requested before the scan had succeeded. */
  | 'NOT_READY'
  /** Anything else. The detail is in the function log, not in the message. */
  | 'UNEXPECTED';

/** Which kind of identity the scanning service saw. Never who it was. */
export type IdentityKind = 'user' | 'application' | 'unknown';

export interface ScanFailure {
  ok: false;
  code: ScanFailureCode;
  /** Safe to show to the person using the app. */
  message: string;
  /** The scan run this failure belongs to, when there is one. */
  scanRunId: string | null;
  /** The status of that scan run after the operation, when known. */
  runStatus: string | null;
  /** How long to wait before trying again, when the service said so. */
  retryAfterSeconds: number | null;
  /** Set for `NOT_AUTHORISED` only, to point at the right remedy. */
  identityKind: IdentityKind | null;
}

export interface StartScanSuccess {
  ok: true;
  scanRunId: string;
  sourceId: string;
  /** The status of the scan run: `running`. */
  status: string;
  /** What the scanning service reported for the request. */
  providerStatus: string;
  /**
   * The kind of identity that the scanning service accepted: a person or an
   * application. It shows how the deployed app reaches the Admin APIs.
   */
  identityKind: IdentityKind;
}

export interface CheckScanSuccess {
  ok: true;
  scanRunId: string;
  /** The status of the scan run: `running`, `succeeded` or `failed`. */
  status: string;
  /** What the scanning service last reported, when it was asked. */
  providerStatus: string | null;
  /** True when the service has finished and the result can be retrieved. */
  resultsReady: boolean;
  assetsDiscovered: number;
  assetsUpdated: number;
  /** Why the run failed, when it has. */
  errorSummary: string | null;
}

/** A part of a scan result that this version does not store. */
export interface UnsupportedCollection {
  /** The name the scanning service gives the collection. */
  name: string;
  /** How many entries it held. */
  count: number;
  /** The names of the properties of an entry. Names only, never values. */
  fields: string[];
}

export interface RetrieveScanSuccess {
  ok: true;
  scanRunId: string;
  /**
   * False when the operation stopped before every asset was stored, to stay
   * within its time limit. Call it again to continue.
   */
  complete: boolean;
  /** The status of the scan run: `running` until complete, then `succeeded`. */
  status: string;
  workspaceName: string;
  /** Assets in the result: the workspace and its supported items. */
  assetsDiscovered: number;
  /** Assets stored so far by this scan run. */
  assetsProcessed: number;
  /** Of those, the assets that were new to the catalogue. */
  assetsCreated: number;
  /** Of those, the assets that the catalogue already held. */
  assetsUpdated: number;
  /** Entries of supported collections that could not be used. */
  itemsSkipped: number;
  unsupportedCollections: UnsupportedCollection[];
}

export type StartScanResult = StartScanSuccess | ScanFailure;
export type CheckScanResult = CheckScanSuccess | ScanFailure;
export type RetrieveScanResult = RetrieveScanSuccess | ScanFailure;