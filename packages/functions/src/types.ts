/**
 * Function schema types for RayfinClient.
 *
 * AUTO-GENERATED — do not edit manually.
 * Re-generated automatically when function source files change.
 *
 * If this file is not updating automatically, run:
 *   rayfin dev functions apply
 *
 * The schema is a closed object type: only the function names listed
 * below are accepted by RayfinClient.functions.<name>.invoke(...).
 * Adding, renaming, or changing the signature of a udf.func() call
 * regenerates this file and surfaces type errors at every consumer.
 *
 * IMPORTANT: This file must NOT import any Node.js packages — it is
 * resolved by the frontend app's TypeScript compiler.
 */

export type AppFunctionsSchema = {
  startWorkspaceScan: {
    input: { workspaceId: string };
    output: { ok: true; scanRunId: string; sourceId: string; status: string; providerStatus: string; identityKind: 'user' | 'application' | 'unknown' } | { ok: false; code: 'INVALID_INPUT' | 'SCAN_IN_PROGRESS' | 'NOT_FOUND' | 'NOT_AUTHORISED' | 'THROTTLED' | 'PROVIDER_UNAVAILABLE' | 'PROVIDER_REJECTED' | 'SCAN_FAILED' | 'RESULT_EXPIRED' | 'WORKSPACE_NOT_RETURNED' | 'NOT_READY' | 'UNEXPECTED'; message: string; scanRunId: null | string; runStatus: null | string; retryAfterSeconds: null | number; identityKind: null | 'user' | 'application' | 'unknown' };
  };
  checkWorkspaceScan: {
    input: { scanRunId: string };
    output: { ok: false; code: 'INVALID_INPUT' | 'SCAN_IN_PROGRESS' | 'NOT_FOUND' | 'NOT_AUTHORISED' | 'THROTTLED' | 'PROVIDER_UNAVAILABLE' | 'PROVIDER_REJECTED' | 'SCAN_FAILED' | 'RESULT_EXPIRED' | 'WORKSPACE_NOT_RETURNED' | 'NOT_READY' | 'UNEXPECTED'; message: string; scanRunId: null | string; runStatus: null | string; retryAfterSeconds: null | number; identityKind: null | 'user' | 'application' | 'unknown' } | { ok: true; scanRunId: string; status: string; providerStatus: null | string; resultsReady: boolean; assetsDiscovered: number; assetsUpdated: number; errorSummary: null | string };
  };
  retrieveWorkspaceScan: {
    input: { scanRunId: string };
    output: { ok: false; code: 'INVALID_INPUT' | 'SCAN_IN_PROGRESS' | 'NOT_FOUND' | 'NOT_AUTHORISED' | 'THROTTLED' | 'PROVIDER_UNAVAILABLE' | 'PROVIDER_REJECTED' | 'SCAN_FAILED' | 'RESULT_EXPIRED' | 'WORKSPACE_NOT_RETURNED' | 'NOT_READY' | 'UNEXPECTED'; message: string; scanRunId: null | string; runStatus: null | string; retryAfterSeconds: null | number; identityKind: null | 'user' | 'application' | 'unknown' } | { ok: true; scanRunId: string; complete: boolean; status: string; workspaceName: string; assetsDiscovered: number; assetsProcessed: number; assetsCreated: number; assetsUpdated: number; itemsSkipped: number; unsupportedCollections: { name: string; count: number; fields: string[] }[] };
  };
};
