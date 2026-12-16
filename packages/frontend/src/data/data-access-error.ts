import { MissingRayfinConfigError } from '@/lib/rayfin-client';

export type DataAccessErrorKind =
  | 'configuration'
  | 'unauthorised'
  | 'network'
  | 'validation'
  | 'not-found'
  | 'conflict'
  | 'rejected'
  | 'app-identity'
  | 'invalid-response'
  | 'unknown';

/**
 * The one error type that leaves the data-access layer.
 *
 * `message` is written for the person using the app and is safe to show. It
 * never contains a query, a response body, a URL or a token. The original
 * error is kept in `cause` for the browser console and for tests.
 */
export class DataAccessError extends Error {
  readonly kind: DataAccessErrorKind;

  constructor(kind: DataAccessErrorKind, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'DataAccessError';
    this.kind = kind;
  }
}

const MESSAGES: Record<
  Exclude<DataAccessErrorKind, 'validation' | 'not-found'>,
  string
> = {
  configuration:
    'This app is not connected to its data service. Deploy the app, or start it with its Fabric configuration, and reload.',
  unauthorised:
    'The data service refused the request. Your session may have ended, or your account may not have access. Reload the page and sign in again.',
  network:
    'The data service could not be reached. Check your connection and try again.',
  conflict:
    'The data service refused the change because of a link between records: other records still refer to this one, or it refers to a record that does not exist.',
  rejected:
    'The data service refused a value because it does not meet the rules for its field.',
  'app-identity':
    'Microsoft Fabric did not let the app call the Power BI Admin API. Fabric gives an app a token for that API only when the app item runs under its own identity, and this app item runs as its owner. A scan cannot run until an administrator has given the app item its own identity.',
  'invalid-response':
    'The data service returned a value that this version of the app does not understand.',
  unknown: 'The data service could not complete the request. Try again.',
};

function statusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

/** The code with which Fabric refuses a call before a function runs. */
function workloadCodeOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const workload = (error as { workload?: unknown }).workload;
  if (typeof workload !== 'object' || workload === null) return undefined;
  const code = (workload as { subErrorCode?: unknown }).subErrorCode;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Fabric issues a token for a custom audience, such as the Power BI API,
 * only to an app item that runs under its own identity.
 */
const ITEM_IDENTITY_REQUIRED =
  'GenericConnectionCustomAudienceRequiresItemIdentity';

function classify(
  error: unknown
): Exclude<DataAccessErrorKind, 'validation' | 'not-found'> {
  if (error instanceof MissingRayfinConfigError) return 'configuration';
  if (workloadCodeOf(error) === ITEM_IDENTITY_REQUIRED) return 'app-identity';

  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : '';
  const status = statusOf(error);

  if (name === 'RayfinConfigError') return 'configuration';
  if (name === 'AuthError' || status === 401 || status === 403) {
    return 'unauthorised';
  }
  if (/\b(401|403|unauthori[sz]ed|forbidden)\b/i.test(message)) {
    return 'unauthorised';
  }
  // An answer with a status came from the service: it was reached.
  if (name === 'TypeError' || (name === 'NetworkError' && status === undefined)) {
    return 'network';
  }
  // The wording of the data service for a foreign key and for a check
  // constraint. Any other wording is reported as an unknown failure.
  if (/other items depend on this record/i.test(message)) return 'conflict';
  if (/does not meet the required constraints/i.test(message)) {
    return 'rejected';
  }
  return 'unknown';
}

/**
 * Converts anything thrown by the Rayfin client into a `DataAccessError`.
 * `action` says what was being attempted, for example `load the sources`.
 * `service` names what was called, when it was not the data service.
 */
export function toDataAccessError(
  error: unknown,
  action: string,
  service = 'data service'
): DataAccessError {
  if (error instanceof DataAccessError) return error;
  const kind = classify(error);
  return new DataAccessError(
    kind,
    `Could not ${action}. ${MESSAGES[kind].replaceAll('data service', service)}`,
    error
  );
}

/** Runs an operation of the Rayfin client and converts its failure. */
export async function guarded<T>(
  action: string,
  operation: () => Promise<T>,
  service?: string
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw toDataAccessError(error, action, service);
  }
}

/** The text to show for any error caught around a data operation. */
export function describeDataError(error: unknown): string {
  if (error instanceof DataAccessError) return error.message;
  return MESSAGES.unknown;
}