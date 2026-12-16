/**
 * The server-side functions of Open Fabric Governance.
 *
 * This file only registers them. What they do is in `fabric-scanner/`.
 *
 * Each function declares the Power BI API as an audience on its context.
 * That declaration is what makes the platform hand the function a token for
 * that audience, issued to the app identity. The token is used inside the
 * function and is never returned, stored or logged.
 */
import {
  UserDataFunctions,
  type RayfinContext,
} from '@microsoft/fabric-user-data-functions';
import type { UniversalAppSchema } from '@rayfin-app/shared';

import type {
  CheckScanResult,
  RetrieveScanResult,
  ScanFailure,
  StartScanResult,
} from './fabric-scanner/contracts.js';
import { describeIdentity } from './fabric-scanner/identity.js';
import {
  checkWorkspaceScan,
  retrieveWorkspaceScan,
  startWorkspaceScan,
  type OperationContext,
} from './fabric-scanner/scan-operations.js';

const udf = new UserDataFunctions();

type ScannerContext = RayfinContext<
  UniversalAppSchema,
  'https://analysis.windows.net/powerbi/api'
>;

function failure(code: ScanFailure['code'], message: string): ScanFailure {
  return {
    ok: false,
    code,
    message,
    scanRunId: null,
    runStatus: null,
    retryAfterSeconds: null,
    identityKind: null,
  };
}

/**
 * Builds what an operation needs from the context of the invocation, runs
 * the operation and turns anything unexpected into a safe answer.
 */
async function run<T>(
  name: string,
  ctx: ScannerContext,
  operation: (context: OperationContext) => Promise<T | ScanFailure>
): Promise<T | ScanFailure> {
  let token: string;
  try {
    token = ctx.Tokens['https://analysis.windows.net/powerbi/api'];
  } catch {
    console.error(`${name}: no token for the Power BI API was provided`);
    return failure(
      'NOT_AUTHORISED',
      'The platform did not provide the app with a token for the Power BI API. Deploy the app again and check that Functions use application authentication.'
    );
  }

  let userId: string | null = null;
  try {
    userId = ctx.user.id;
  } catch {
    // The run is then recorded without the person who started it.
  }

  try {
    return await operation({
      data: ctx.getDataClient(),
      scanner: {
        token,
        fetch: globalThis.fetch,
        sleep: (milliseconds) =>
          new Promise((resolve) => setTimeout(resolve, milliseconds)),
      },
      identityKind: describeIdentity(token),
      userId,
      now: () => new Date(),
    });
  } catch (error) {
    // The log is for the owner of the app. It gets the kind of error and the
    // start of its message, which comes from the data service or from this
    // code. It never gets a token, a request or an answer of the scanner.
    const detail =
      error instanceof Error
        ? `${error.name}: ${error.message.slice(0, 300)}`
        : 'a value that is not an error';
    console.error(`${name}: unexpected failure: ${detail}`);
    return failure(
      'UNEXPECTED',
      'The scan operation could not be completed. Try again; if it keeps failing, the owner of the app can find the cause in the function log.'
    );
  }
}

udf.func(
  'startWorkspaceScan',
  async (
    workspaceId: string,
    ctx: RayfinContext<
      UniversalAppSchema,
      'https://analysis.windows.net/powerbi/api'
    >
  ): Promise<StartScanResult> =>
    run('startWorkspaceScan', ctx, (context) =>
      startWorkspaceScan(context, workspaceId)
    ),
  []
);

udf.func(
  'checkWorkspaceScan',
  async (
    scanRunId: string,
    ctx: RayfinContext<
      UniversalAppSchema,
      'https://analysis.windows.net/powerbi/api'
    >
  ): Promise<CheckScanResult> =>
    run('checkWorkspaceScan', ctx, (context) =>
      checkWorkspaceScan(context, scanRunId)
    ),
  []
);

udf.func(
  'retrieveWorkspaceScan',
  async (
    scanRunId: string,
    ctx: RayfinContext<
      UniversalAppSchema,
      'https://analysis.windows.net/powerbi/api'
    >
  ): Promise<RetrieveScanResult> =>
    run('retrieveWorkspaceScan', ctx, (context) =>
      retrieveWorkspaceScan(context, scanRunId)
    ),
  []
);