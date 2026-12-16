/**
 * Display helpers for values read from the catalogue. Everything that reaches
 * the screen goes through one of these, so a missing or unexpected value
 * shows as readable text and never as `null`, `[object Object]` or
 * `Invalid Date`.
 */

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const countFormatter = new Intl.NumberFormat();

export function formatDateTime(value: Date | null): string | null {
  if (!value || Number.isNaN(value.getTime())) return null;
  return dateTimeFormatter.format(value);
}

export function formatCount(value: number): string {
  return countFormatter.format(Number.isFinite(value) ? value : 0);
}

/** `1 asset`, `2 assets`. */
export function formatQuantity(
  value: number,
  singular: string,
  plural: string
): string {
  return `${formatCount(value)} ${value === 1 ? singular : plural}`;
}

/**
 * Turns a stored vocabulary value into a label: `semantic-model` becomes
 * `Semantic model`. Used for values this version has no specific label for.
 */
export function humanise(value: string): string {
  const words = value.replace(/[-_]+/g, ' ').trim();
  if (words.length === 0) return 'Not specified';
  return words.charAt(0).toUpperCase() + words.slice(1);
}