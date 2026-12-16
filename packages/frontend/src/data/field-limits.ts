/**
 * Maximum lengths of the text fields, as declared on the entities in
 * `packages/data/src`. The data-access services check input against these
 * before sending it, so that a value that is too long gives a clear message
 * instead of a database error.
 *
 * Keep in step with the entities. `packages/data/test/schema.spec.mjs` holds
 * the same figures for the entity side and fails when an entity changes.
 */
export const FIELD_LIMITS = {
  MetadataSource: {
    providerType: 64,
    displayName: 200,
    sourceIdentifier: 400,
    description: 2000,
    connectionStatus: 32,
  },
  CatalogAsset: {
    sourceAssetId: 450,
    parentSourceAssetId: 450,
    assetType: 64,
    displayName: 400,
    fullyQualifiedName: 2000,
    description: 2000,
    location: 2000,
  },
  ScanRun: {
    scanMode: 32,
    status: 32,
    errorSummary: 2000,
    initiatedBy: 200,
    providerScanId: 64,
    providerStatus: 32,
  },
} as const;