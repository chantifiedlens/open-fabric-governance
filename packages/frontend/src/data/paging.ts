/**
 * Bounded reading of a paged collection.
 *
 * The data API returns one page at a time. A list in the app reads pages until
 * the collection ends or a ceiling is reached, and says so when it stopped
 * early, so that a screen never presents a partial list as complete.
 */

export const PAGE_SIZE = 100;

/** The most records a single list reads. */
export const MAX_RECORDS = 1000;

export interface Page<T> {
  items: T[];
  hasNextPage?: boolean | null;
  endCursor?: string | null;
}

export interface Listing<T> {
  items: T[];
  /** True when more records exist than were read. */
  truncated: boolean;
}

export async function readAllPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<Page<T>>,
  maxRecords: number = MAX_RECORDS
): Promise<Listing<T>> {
  const items: T[] = [];
  let cursor: string | undefined;

  for (;;) {
    const page = await fetchPage(cursor);
    items.push(...page.items);

    const next = page.hasNextPage === true ? page.endCursor : undefined;
    if (items.length >= maxRecords) {
      return {
        items: items.slice(0, maxRecords),
        truncated: items.length > maxRecords || Boolean(next),
      };
    }
    // A page that claims a successor but gives no cursor, or is empty, cannot
    // advance. Stop rather than request the same page again.
    if (!next || page.items.length === 0) {
      return { items, truncated: false };
    }
    cursor = next;
  }
}