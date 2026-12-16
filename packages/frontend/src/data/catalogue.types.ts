import type {
  ConnectionStatus,
  ScanMode,
  ScanStatus,
} from '@rayfin-app/shared';

/**
 * The shapes the app works with. They are the stored records after
 * normalisation: every date is a `Date` or `null`, every boolean a boolean,
 * every missing optional value `null`.
 *
 * Vocabulary fields (`providerType`, `connectionStatus`, `assetType`,
 * `scanMode`, `status`) are plain text here, because the database stores them
 * as text and a record may carry a value that this version does not know.
 * Writes are typed with the known values.
 */

export interface MetadataSource {
  id: string;
  providerType: string;
  displayName: string;
  /** Identifies the source in its platform. Never a credential. */
  sourceIdentifier: string;
  description: string | null;
  connectionStatus: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  lastSuccessfulDiscoveryAt: Date | null;
}

export interface NewMetadataSource {
  providerType: string;
  displayName: string;
  sourceIdentifier: string;
  description?: string | null;
  /** Defaults to `not-tested`. */
  connectionStatus?: ConnectionStatus;
}

export interface MetadataSourceChanges {
  displayName?: string;
  sourceIdentifier?: string;
  description?: string | null;
  connectionStatus?: ConnectionStatus;
  lastSuccessfulDiscoveryAt?: Date | null;
}

export interface CatalogAsset {
  id: string;
  sourceId: string;
  /** Display name of the source, when the query asked for it. */
  sourceDisplayName: string | null;
  sourceAssetId: string;
  parentSourceAssetId: string | null;
  assetType: string;
  displayName: string;
  fullyQualifiedName: string;
  description: string | null;
  location: string | null;
  sourceModifiedAt: Date | null;
  lastDiscoveredAt: Date | null;
  isDeleted: boolean;
}

export interface NewCatalogAsset {
  sourceId: string;
  sourceAssetId: string;
  parentSourceAssetId?: string | null;
  assetType: string;
  displayName: string;
  fullyQualifiedName: string;
  description?: string | null;
  location?: string | null;
  sourceModifiedAt?: Date | null;
  /** Defaults to the time of the call. */
  lastDiscoveredAt?: Date;
}

export interface CatalogAssetChanges {
  parentSourceAssetId?: string | null;
  assetType?: string;
  displayName?: string;
  fullyQualifiedName?: string;
  description?: string | null;
  location?: string | null;
  sourceModifiedAt?: Date | null;
  lastDiscoveredAt?: Date;
  isDeleted?: boolean;
}

export interface ScanRun {
  id: string;
  sourceId: string;
  /** Display name of the source, when the query asked for it. */
  sourceDisplayName: string | null;
  scanMode: string;
  status: string;
  startedAt: Date | null;
  completedAt: Date | null;
  assetsDiscovered: number;
  assetsUpdated: number;
  errorSummary: string | null;
  initiatedBy: string | null;
  /** The identifier the source's scanning service gave to the request. */
  providerScanId: string | null;
  /** The state the source's scanning service last reported. */
  providerStatus: string | null;
}

export interface NewScanRun {
  sourceId: string;
  scanMode: ScanMode;
  /** Defaults to `queued`. */
  status?: ScanStatus;
  /** Defaults to the time of the call. */
  startedAt?: Date;
  /** An opaque user identifier or a process name. Never an email address. */
  initiatedBy?: string | null;
}

export interface ScanRunChanges {
  status?: ScanStatus;
  completedAt?: Date | null;
  assetsDiscovered?: number;
  assetsUpdated?: number;
  errorSummary?: string | null;
}