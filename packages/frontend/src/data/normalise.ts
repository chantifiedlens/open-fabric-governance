import { DataAccessError } from './data-access-error';

/**
 * Conversions applied where records leave the data service.
 *
 * The data API returns only the selected fields, a date as a `Date` or as a
 * string, a boolean as a boolean or as `'true'`/`'false'`, and a missing
 * optional value as `null` or not at all. The rest of the app works with the
 * normalised shapes in `catalogue.types.ts` and never sees those variations.
 */

export function toText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function toOptionalText(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function toDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string' && value.length > 0) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function toBoolean(value: unknown, field: string): boolean {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new DataAccessError(
    'invalid-response',
    `The data service returned a value for "${field}" that is not true or false.`
  );
}

export function toCount(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 0
    ? Math.trunc(parsed)
    : 0;
}