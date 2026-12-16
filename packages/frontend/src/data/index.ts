/**
 * The app's data-access layer: the only place that talks to the Rayfin data
 * service. Pages and hooks import from here and never build a query
 * themselves.
 */
export type {
  CatalogAsset,
  CatalogAssetChanges,
  MetadataSource,
  MetadataSourceChanges,
  NewCatalogAsset,
  NewMetadataSource,
  NewScanRun,
  ScanRun,
  ScanRunChanges,
} from './catalogue.types';
export {
  createCatalogAsset,
  deleteCatalogAsset,
  getCatalogAsset,
  listCatalogAssets,
  updateCatalogAsset,
  type CatalogAssetFilter,
} from './catalog-assets.service';
export {
  DataAccessError,
  describeDataError,
  type DataAccessErrorKind,
} from './data-access-error';
export { FIELD_LIMITS } from './field-limits';
export {
  createMetadataSource,
  deleteMetadataSource,
  getMetadataSource,
  listMetadataSources,
  updateMetadataSource,
} from './metadata-sources.service';
export type { Listing } from './paging';
export {
  checkWorkspaceScan,
  parseWorkspaceId,
  retrieveWorkspaceScan,
  startWorkspaceScan,
  type CheckScanResult,
  type RetrieveScanResult,
  type ScanFailure,
  type ScanFailureCode,
  type ScanSummary,
  type StartScanResult,
} from './workspace-scans.service';
export {
  createScanRun,
  deleteScanRun,
  getScanRun,
  listScanRuns,
  updateScanRun,
  type ScanRunFilter,
} from './scan-runs.service';