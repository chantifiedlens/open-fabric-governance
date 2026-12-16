/**
 * Maximum lengths of the text fields that the scanner writes, as declared on
 * the entities in `packages/data/src`. A value that is longer is shortened
 * before it is stored, so that a long name in a source cannot fail a scan.
 *
 * Keep in step with the entities. `packages/data/test/schema.spec.mjs` pins
 * the entity side and fails when an entity changes.
 */
export const FIELD_LIMITS = {
  source: {
    displayName: 200,
  },
  asset: {
    sourceAssetId: 450,
    assetType: 64,
    displayName: 400,
    fullyQualifiedName: 2000,
    description: 2000,
    location: 2000,
  },
  scanRun: {
    errorSummary: 2000,
    initiatedBy: 200,
    providerScanId: 64,
    providerStatus: 32,
  },
} as const;