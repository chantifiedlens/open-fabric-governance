/**
 * The three scan operations.
 *
 * A scan of a workspace takes longer than a function may run, and the
 * scanning service works asynchronously anyway. The work is therefore split
 * into three operations that each do a bounded amount and then return:
 *
 *   startWorkspaceScan     record the run and submit one workspace
 *   checkWorkspaceScan     ask the service once how far the scan is
 *   retrieveWorkspaceScan  read the result and store it in the catalogue
 *
 * The browser decides when to call the next one. Everything an operation
 * needs to continue is in the scan run record, so a run survives a closed
 * browser tab and can be picked up by anyone who may use the app.
 *
 * Two identities are involved, and they are kept apart:
 *
 * - calls to the scanning service use the token of the app identity;
 * - reads and writes of the catalogue use the data client of the invocation,
 *   which acts as the signed-in person.
 */
import {
  createAsset,
  createScanRun,
  createWorkspaceSource,
  findRunningScan,
  findWorkspaceSource,
  getScanRun,
  getSource,
  loadAssetIndex,
  markSourceDiscovered,
  markSourceFailed,
  updateAsset,
  updateScanRun,
  type CatalogueData,
  type StoredScanRun,
} from './catalogue-store.js';
import type {
  CheckScanResult,
  IdentityKind,
  RetrieveScanResult,
  ScanFailure,
  ScanFailureCode,
  StartScanResult,
} from './contracts.js';
import { parseUuid } from './identifiers.js';
import { mapScanResult } from './scan-result-mapper.js';
import {
  getScanResult,
  getScanStatus,
  submitWorkspaceScan,
  type ScannerClientOptions,
  type ScannerFailure,
} from './scanner-api.js';

/** The scanning service keeps a result for 24 hours. */
const RESULT_LIFETIME_MS = 24 * 60 * 60 * 1000;
/**
 * How long `retrieveWorkspaceScan` spends storing assets before it returns
 * what it has done. A function is stopped after 240 seconds; this leaves
 * room for the calls before and after the loop.
 */
export const DEFAULT_STORE_BUDGET_MS = 150_000;
/** The counts of a run are saved after this many stored assets. */
const PROGRESS_INTERVAL = 20;

export interface OperationContext {
  /** The data client of the invocation. Acts as the signed-in person. */
  data: CatalogueData;
  /** Access to the scanning service. Acts as the app identity. */
  scanner: ScannerClientOptions;
  /** The kind of identity behind the scanner token. */
  identityKind: IdentityKind;
  /** An opaque identifier of the signed-in person, when it is known. */
  userId: string | null;
  now: () => Date;
}

function fail(
  code: ScanFailureCode,
  message: string,
  detail: Partial<Omit<ScanFailure, 'ok' | 'code' | 'message'>> = {}
): ScanFailure {
  return {
    ok: false,
    code,
    message,
    scanRunId: detail.scanRunId ?? null,
    runStatus: detail.runStatus ?? null,
    retryAfterSeconds: detail.retryAfterSeconds ?? null,
    identityKind: detail.identityKind ?? null,
  };
}

/** `(403, PowerBINotAuthorizedException)`, with whatever is known. */
function describeAnswer(failure: ScannerFailure): string {
  const parts = [failure.status, failure.providerErrorCode].filter(
    (part) => part !== null
  );
  return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}

function notAuthorisedMessage(identityKind: IdentityKind): string {
  if (identityKind === 'application') {
    return 'The Power BI Admin API refused the request. The app calls it as a service principal, which must be a member of a security group that the Fabric tenant setting "Service principals can access read-only admin APIs" allows.';
  }
  if (identityKind === 'user') {
    return 'The Power BI Admin API refused the request. The app calls it as the owner of the app item in Fabric, and that account must be a Fabric administrator.';
  }
  return 'The Power BI Admin API refused the request. The identity that the app runs as is not allowed to use the read-only Admin APIs.';
}

/** A message for a failed call to the scanning service. Safe to show. */
function scannerMessage(
  failure: ScannerFailure,
  identityKind: IdentityKind
): string {
  switch (failure.code) {
    case 'NOT_AUTHORISED':
      return notAuthorisedMessage(identityKind);
    case 'THROTTLED':
      return 'The scanning service is limiting requests at the moment. Try again later.';
    case 'PROVIDER_UNAVAILABLE':
      return 'The scanning service did not answer. Try again in a moment.';
    case 'NOT_FOUND':
      return 'The scanning service no longer knows this scan.';
    case 'INVALID_RESPONSE':
      return 'The scanning service sent an answer that this version does not understand.';
    default:
      return 'The scanning service rejected the request.';
  }
}

function scannerFailureCode(failure: ScannerFailure): ScanFailureCode {
  switch (failure.code) {
    case 'NOT_AUTHORISED':
    case 'THROTTLED':
    case 'PROVIDER_UNAVAILABLE':
      return failure.code;
    case 'NOT_FOUND':
      return 'RESULT_EXPIRED';
    default:
      return 'PROVIDER_REJECTED';
  }
}

/** Ends a run as failed and records why, in words that are safe to store. */
async function failRun(
  context: OperationContext,
  scanRunId: string,
  errorSummary: string,
  providerStatus?: string
): Promise<void> {
  await updateScanRun(context.data, scanRunId, {
    status: 'failed',
    completedAt: context.now(),
    errorSummary,
    ...(providerStatus === undefined ? {} : { providerStatus }),
  });
}

function hasExpired(run: StoredScanRun, now: Date): boolean {
  return now.getTime() - run.startedAt.getTime() > RESULT_LIFETIME_MS;
}

// ---- Start -----------------------------------------------------------------

/**
 * Registers the workspace as a source if it is not one yet, records a scan
 * run and submits exactly that workspace to the scanning service.
 */
export async function startWorkspaceScan(
  context: OperationContext,
  workspaceIdInput: unknown
): Promise<StartScanResult> {
  const workspaceId = parseUuid(workspaceIdInput);
  if (!workspaceId) {
    return fail(
      'INVALID_INPUT',
      'The workspace ID must be a GUID, for example 00000000-0000-0000-0000-000000000000.'
    );
  }

  const { data } = context;
  const startedAt = context.now();
  const source =
    (await findWorkspaceSource(data, workspaceId)) ??
    (await createWorkspaceSource(data, workspaceId, startedAt));

  const running = await findRunningScan(data, source.id);
  if (running) {
    if (!hasExpired(running, startedAt)) {
      return fail(
        'SCAN_IN_PROGRESS',
        'A scan of this workspace is already running. Check its progress instead of starting another.',
        { scanRunId: running.id, runStatus: running.status }
      );
    }
    // Its result is gone. Close it, so that it does not stay open for ever.
    await failRun(
      context,
      running.id,
      'The scan was not completed within 24 hours, and the scanning service keeps a result for 24 hours only.'
    );
  }

  const scanRunId = await createScanRun(data, {
    sourceId: source.id,
    startedAt,
    initiatedBy: context.userId,
  });

  const submitted = await submitWorkspaceScan(context.scanner, workspaceId);
  if (!submitted.ok) {
    await failRun(
      context,
      scanRunId,
      `The scan could not be submitted${describeAnswer(submitted)}. ${scannerMessage(submitted, context.identityKind)}`
    );
    if (submitted.code === 'NOT_AUTHORISED') {
      await markSourceFailed(data, source.id, context.now());
    }
    return fail(
      scannerFailureCode(submitted),
      scannerMessage(submitted, context.identityKind),
      {
        scanRunId,
        runStatus: 'failed',
        retryAfterSeconds: submitted.retryAfterSeconds,
        identityKind:
          submitted.code === 'NOT_AUTHORISED' ? context.identityKind : null,
      }
    );
  }

  await updateScanRun(data, scanRunId, {
    providerScanId: submitted.value.scanId,
    providerStatus: submitted.value.status,
  });
  return {
    ok: true,
    scanRunId,
    sourceId: source.id,
    status: 'running',
    providerStatus: submitted.value.status,
    identityKind: context.identityKind,
  };
}

// ---- Check -----------------------------------------------------------------

/**
 * Asks the scanning service once how far a run is, and records the answer.
 * It never waits for the scan: the caller asks again later.
 */
export async function checkWorkspaceScan(
  context: OperationContext,
  scanRunIdInput: unknown
): Promise<CheckScanResult> {
  const scanRunId = parseUuid(scanRunIdInput);
  if (!scanRunId) {
    return fail('INVALID_INPUT', 'The scan identifier is not valid.');
  }
  const run = await getScanRun(context.data, scanRunId);
  if (!run) return fail('NOT_FOUND', 'This scan does not exist any more.');

  const report = (
    status: string,
    providerStatus: string | null,
    errorSummary: string | null = run.errorSummary
  ): CheckScanResult => ({
    ok: true,
    scanRunId,
    status,
    providerStatus,
    resultsReady: status === 'running' && providerStatus === 'Succeeded',
    assetsDiscovered: run.assetsDiscovered,
    assetsUpdated: run.assetsUpdated,
    errorSummary,
  });

  // A run that has ended needs no question to the service.
  if (run.status !== 'running') return report(run.status, run.providerStatus);

  const unfinished = await endIfUnusable(context, run);
  if (unfinished) return unfinished;

  const status = await getScanStatus(
    context.scanner,
    run.providerScanId as string
  );
  if (!status.ok) {
    if (status.code === 'NOT_FOUND') {
      const summary =
        'The scanning service no longer knows this scan. Start a new scan.';
      await failRun(context, scanRunId, summary);
      return fail('RESULT_EXPIRED', summary, { scanRunId, runStatus: 'failed' });
    }
    // Anything else may pass: the run stays open so that it can be checked
    // again once the cause is gone.
    return fail(
      scannerFailureCode(status),
      scannerMessage(status, context.identityKind),
      {
        scanRunId,
        runStatus: 'running',
        retryAfterSeconds: status.retryAfterSeconds,
        identityKind:
          status.code === 'NOT_AUTHORISED' ? context.identityKind : null,
      }
    );
  }

  const providerStatus = status.value.status;
  if (providerStatus === 'Failed') {
    const summary = `The scanning service reported that the scan failed${
      status.value.errorCode ? ` (${status.value.errorCode})` : ''
    }.`;
    await failRun(context, scanRunId, summary, providerStatus);
    return report('failed', providerStatus, summary);
  }
  if (providerStatus !== run.providerStatus) {
    await updateScanRun(context.data, scanRunId, { providerStatus });
  }
  return report('running', providerStatus);
}

/**
 * Ends a running scan that can no longer produce a result: one that was
 * never submitted, or one whose result the service has discarded.
 */
async function endIfUnusable(
  context: OperationContext,
  run: StoredScanRun
): Promise<ScanFailure | null> {
  if (!run.providerScanId || !parseUuid(run.providerScanId)) {
    const summary =
      'The scan was recorded but never submitted to the scanning service. Start a new scan.';
    await failRun(context, run.id, summary);
    return fail('SCAN_FAILED', summary, {
      scanRunId: run.id,
      runStatus: 'failed',
    });
  }
  if (hasExpired(run, context.now())) {
    const summary =
      'The scan is more than 24 hours old, and the scanning service keeps a result for 24 hours only. Start a new scan.';
    await failRun(context, run.id, summary);
    return fail('RESULT_EXPIRED', summary, {
      scanRunId: run.id,
      runStatus: 'failed',
    });
  }
  return null;
}

// ---- Retrieve --------------------------------------------------------------

/**
 * Reads the result of a scan that has succeeded and stores the workspace and
 * its items in the catalogue.
 *
 * An asset that the catalogue already holds is updated, never duplicated: it
 * is recognised by its source and by the identifier the source gives it.
 * Nothing is deleted, and nothing is marked as deleted.
 *
 * The operation stops when its time is nearly used and says so. Calling it
 * again continues where it stopped: an asset that this run has already
 * stored carries the run's start time as its discovery time and is skipped.
 */
export async function retrieveWorkspaceScan(
  context: OperationContext,
  scanRunIdInput: unknown,
  options: { storeBudgetMs?: number } = {}
): Promise<RetrieveScanResult> {
  const scanRunId = parseUuid(scanRunIdInput);
  if (!scanRunId) {
    return fail('INVALID_INPUT', 'The scan identifier is not valid.');
  }
  const { data } = context;
  const run = await getScanRun(data, scanRunId);
  if (!run) return fail('NOT_FOUND', 'This scan does not exist any more.');

  const source = await getSource(data, run.sourceId);
  if (!source) {
    return fail('NOT_FOUND', 'The source of this scan does not exist any more.', {
      scanRunId,
      runStatus: run.status,
    });
  }

  if (run.status === 'succeeded') {
    // Already stored. Answer from the record instead of doing it again.
    return {
      ok: true,
      scanRunId,
      complete: true,
      status: run.status,
      workspaceName: source.displayName,
      assetsDiscovered: run.assetsDiscovered,
      assetsProcessed: run.assetsDiscovered,
      assetsCreated: Math.max(0, run.assetsDiscovered - run.assetsUpdated),
      assetsUpdated: run.assetsUpdated,
      itemsSkipped: 0,
      unsupportedCollections: [],
    };
  }
  if (run.status !== 'running') {
    return fail(
      'SCAN_FAILED',
      run.errorSummary ?? 'This scan has ended without a result.',
      { scanRunId, runStatus: run.status }
    );
  }

  const unusable = await endIfUnusable(context, run);
  if (unusable) return unusable;
  const providerScanId = run.providerScanId as string;

  // The result may be read only once the service says the scan succeeded.
  const status = await getScanStatus(context.scanner, providerScanId);
  if (!status.ok) {
    if (status.code === 'NOT_FOUND') {
      const summary =
        'The scanning service no longer knows this scan. Start a new scan.';
      await failRun(context, scanRunId, summary);
      return fail('RESULT_EXPIRED', summary, { scanRunId, runStatus: 'failed' });
    }
    return fail(
      scannerFailureCode(status),
      scannerMessage(status, context.identityKind),
      {
        scanRunId,
        runStatus: 'running',
        retryAfterSeconds: status.retryAfterSeconds,
        identityKind:
          status.code === 'NOT_AUTHORISED' ? context.identityKind : null,
      }
    );
  }
  if (status.value.status === 'Failed') {
    const summary = `The scanning service reported that the scan failed${
      status.value.errorCode ? ` (${status.value.errorCode})` : ''
    }.`;
    await failRun(context, scanRunId, summary, status.value.status);
    return fail('SCAN_FAILED', summary, { scanRunId, runStatus: 'failed' });
  }
  if (status.value.status !== 'Succeeded') {
    return fail(
      'NOT_READY',
      'The scan has not finished yet. Check its progress again later.',
      { scanRunId, runStatus: 'running' }
    );
  }

  const result = await getScanResult(
    context.scanner,
    providerScanId,
    status.location
  );
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      const summary =
        'The result of this scan is no longer available from the scanning service. Start a new scan.';
      await failRun(context, scanRunId, summary, 'Succeeded');
      return fail('RESULT_EXPIRED', summary, { scanRunId, runStatus: 'failed' });
    }
    return fail(
      scannerFailureCode(result),
      scannerMessage(result, context.identityKind),
      {
        scanRunId,
        runStatus: 'running',
        retryAfterSeconds: result.retryAfterSeconds,
        identityKind:
          result.code === 'NOT_AUTHORISED' ? context.identityKind : null,
      }
    );
  }

  // From here on only the mapped assets are used. The document itself is
  // not stored, logged or returned.
  const mapped = mapScanResult(result.value, source.sourceIdentifier);
  if (!mapped) {
    const summary =
      'The scanning service returned no metadata for this workspace. Check that the workspace ID is correct and that the workspace still exists.';
    await failRun(context, scanRunId, summary, 'Succeeded');
    await markSourceFailed(data, source.id, context.now());
    return fail('WORKSPACE_NOT_RETURNED', summary, {
      scanRunId,
      runStatus: 'failed',
    });
  }

  const deadline =
    context.now().getTime() +
    (options.storeBudgetMs ?? DEFAULT_STORE_BUDGET_MS);
  const index = await loadAssetIndex(data, source.id);

  // Counts that earlier calls of this operation saved for this run.
  const savedUpdated = run.assetsUpdated;
  const savedCreated = Math.max(0, run.assetsDiscovered - run.assetsUpdated);
  let created = 0;
  let updated = 0;
  let alreadyStored = 0;
  let unsaved = 0;
  let outOfTime = false;

  const saveProgress = async () => {
    await updateScanRun(data, scanRunId, {
      providerStatus: 'Succeeded',
      assetsDiscovered: savedCreated + savedUpdated + created + updated,
      assetsUpdated: savedUpdated + updated,
    });
    unsaved = 0;
  };

  for (const asset of mapped.assets) {
    const existing = index.get(asset.sourceAssetId);
    if (
      existing?.lastDiscoveredAt &&
      existing.lastDiscoveredAt.getTime() >= run.startedAt.getTime()
    ) {
      alreadyStored += 1;
      continue;
    }
    if (context.now().getTime() >= deadline) {
      outOfTime = true;
      break;
    }
    if (existing) {
      await updateAsset(data, existing.id, asset, run.startedAt);
      updated += 1;
    } else {
      const id = await createAsset(data, source.id, asset, run.startedAt);
      index.set(asset.sourceAssetId, { id, lastDiscoveredAt: run.startedAt });
      created += 1;
    }
    unsaved += 1;
    if (unsaved >= PROGRESS_INTERVAL) await saveProgress();
  }

  const total = mapped.assets.length;
  const summary = {
    ok: true as const,
    scanRunId,
    workspaceName: mapped.name,
    assetsDiscovered: total,
    itemsSkipped: mapped.itemsSkipped,
    unsupportedCollections: mapped.unsupportedCollections,
  };

  if (outOfTime) {
    await saveProgress();
    return {
      ...summary,
      complete: false,
      status: 'running',
      assetsProcessed: alreadyStored + created + updated,
      assetsCreated: savedCreated + created,
      assetsUpdated: savedUpdated + updated,
    };
  }

  const finishedAt = context.now();
  const totalUpdated = Math.min(total, savedUpdated + updated);
  await markSourceDiscovered(data, source.id, mapped.name, finishedAt);
  await updateScanRun(data, scanRunId, {
    status: 'succeeded',
    providerStatus: 'Succeeded',
    completedAt: finishedAt,
    assetsDiscovered: total,
    assetsUpdated: totalUpdated,
  });
  return {
    ...summary,
    complete: true,
    status: 'succeeded',
    assetsProcessed: total,
    assetsCreated: total - totalUpdated,
    assetsUpdated: totalUpdated,
  };
}
