import { DataAccessError } from './data-access-error';

/**
 * Input checks that mirror the database constraints, so that a caller gets a
 * clear message before a request is sent.
 */

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalid(message: string): DataAccessError {
  return new DataAccessError('validation', message);
}

export function requireId(label: string, value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw invalid(`${label} must be a record identifier.`);
  }
  return value;
}

/** A required text value: trimmed, not empty, within its limit. */
export function requireText(label: string, value: unknown, max: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw invalid(`${label} is required.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw invalid(`${label} must be ${max} characters or fewer.`);
  }
  return trimmed;
}

/**
 * An optional text value. `undefined` means "leave as it is" and stays
 * `undefined`; `null` or an empty value clears the field.
 */
export function optionalText(
  label: string,
  value: unknown,
  max: number
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') {
    throw invalid(`${label} must be text.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > max) {
    throw invalid(`${label} must be ${max} characters or fewer.`);
  }
  return trimmed;
}

export function requireDate(label: string, value: unknown): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw invalid(`${label} must be a date.`);
  }
  return value;
}

export function optionalDate(
  label: string,
  value: unknown
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return requireDate(label, value);
}

export function requireCount(label: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw invalid(`${label} must be a whole number of zero or more.`);
  }
  return value;
}