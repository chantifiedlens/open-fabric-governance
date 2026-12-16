import type {
  CatalogAssetRecord,
  MetadataSourceRecord,
  ScanRunRecord,
  UniversalAppSchema,
} from '@rayfin-app/shared';

import type { CatalogAsset } from './CatalogAsset.js';
import type { MetadataSource } from './MetadataSource.js';
import type { ScanRun } from './ScanRun.js';

/**
 * Compile-time guards that keep the decorated entities and the shared record
 * contracts in step. The browser client is typed by the records and the
 * database is created from the entities, so a field added to one side only
 * would be invisible to the compiler without these checks.
 *
 * Nothing here runs: each line fails `npm run typecheck` when it stops being
 * true. Registration of the classes in `schema` is checked at runtime by
 * `test/schema.spec.mjs`.
 */
type SameKeys<A, B> = [keyof A] extends [keyof B]
  ? [keyof B] extends [keyof A]
    ? true
    : never
  : never;

true satisfies SameKeys<MetadataSource, MetadataSourceRecord>;
true satisfies SameKeys<CatalogAsset, CatalogAssetRecord>;
true satisfies SameKeys<ScanRun, ScanRunRecord>;

// The client schema must name exactly the declared entities.
true satisfies SameKeys<
  UniversalAppSchema,
  { MetadataSource: unknown; CatalogAsset: unknown; ScanRun: unknown }
>;
