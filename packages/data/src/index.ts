import { CatalogAsset } from './CatalogAsset.js';
import { MetadataSource } from './MetadataSource.js';
import { ScanRun } from './ScanRun.js';
import type { UniversalAppSchema } from '@rayfin-app/shared';

/**
 * The app's Rayfin data schema: the initial canonical metadata entities.
 *
 * `UniversalAppSchema` in `@rayfin-app/shared` is what makes
 * `(await getRayfinClient()).data.<Entity>` typed, so keep it in step with
 * `schema` below. A class registered here but missing from the shared type is
 * reachable at runtime and invisible to the compiler.
 *
 * To add an entity: declare it as a decorated class in this folder with an
 * explicit permission decorator and a `max` on every text field, export it
 * here, register it in `schema`, add its record contract to
 * `@rayfin-app/shared`, and add it to `contract-alignment.ts`.
 */
export type { UniversalAppSchema };
export { CatalogAsset, MetadataSource, ScanRun };

export const schema = [MetadataSource, CatalogAsset, ScanRun];
