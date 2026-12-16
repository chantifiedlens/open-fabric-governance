import type { AppFunctionsSchema } from '@rayfin-app/functions/types';

import { getRayfinClient } from '@/lib/rayfin-client';

import { guarded } from './data-access-error';

/**
 * Calls of the app's server-side scan functions.
 *
 * A scan of a workspace is three operations, because the scanning service of
 * Microsoft works asynchronously and a function may not run for long: start
 * it, ask how far it is, and store its result. Each call here is one such
 * operation. The functions run in Fabric with the identity of the app; the
 * browser never sees a token of the scanning service.
 *
 * A function answers with `ok: true` or with `ok: false`, a code and a
 * message that is safe to show. A call that does not get an answer at all
 * throws a `DataAccessError`.
 */

export type StartScanResult =
  AppFunctionsSchema['startWorkspaceScan']['output'];
export type CheckScanResult =
  AppFunctionsSchema['checkWorkspaceScan']['output'];
export type RetrieveScanResult =
  AppFunctionsSchema['retrieveWorkspaceScan']['output'];

export type ScanFailure = Extract<StartScanResult, { ok: false }>;
export type ScanFailureCode = ScanFailure['code'];
export type ScanSummary = Extract<RetrieveScanResult, { ok: true }>;

const SERVICE = 'server-side function';
/** Starting and checking are short. Do not wait for them much longer. */
const SHORT_CALL_TIMEOUT_MS = 120_000;

const GUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const WORKSPACE_ID = new RegExp(`^${GUID}$`, 'i');
const WORKSPACE_ADDRESS = new RegExp(`/groups/(${GUID})(?:[/?#]|$)`, 'i');

/**
 * Finds the workspace ID in what a person typed or pasted: the ID itself, or
 * the address of the workspace in Microsoft Fabric, which holds the ID after
 * `/groups/`. Returns `null` when there is none.
 */
export function parseWorkspaceId(input: string): string | null {
  const text = input.trim();
  if (WORKSPACE_ID.test(text)) return text.toLowerCase();
  const fromAddress = WORKSPACE_ADDRESS.exec(text)?.[1];
  return fromAddress ? fromAddress.toLowerCase() : null;
}

/** Records a scan run and submits one workspace to the scanning service. */
export function startWorkspaceScan(
  workspaceId: string
): Promise<StartScanResult> {
  return guarded(
    'start the scan',
    async () =>
      (await getRayfinClient()).functions.startWorkspaceScan.invoke(
        { workspaceId },
        { timeoutMs: SHORT_CALL_TIMEOUT_MS }
      ),
    SERVICE
  );
}

/** Asks the scanning service once how far a scan run is. */
export function checkWorkspaceScan(
  scanRunId: string
): Promise<CheckScanResult> {
  return guarded(
    'check the scan',
    async () =>
      (await getRayfinClient()).functions.checkWorkspaceScan.invoke(
        { scanRunId },
        { timeoutMs: SHORT_CALL_TIMEOUT_MS }
      ),
    SERVICE
  );
}

/**
 * Stores the result of a scan that has finished. When the answer has
 * `complete: false`, call it again: it continues where it stopped.
 */
export function retrieveWorkspaceScan(
  scanRunId: string
): Promise<RetrieveScanResult> {
  return guarded(
    'store the scan result',
    async () =>
      (await getRayfinClient()).functions.retrieveWorkspaceScan.invoke({
        scanRunId,
      }),
    SERVICE
  );
}