/**
 * Browser-safe contracts shared by the data registration package and frontend.
 *
 * Each record shape mirrors a decorated runtime entity in `@rayfin-app/data`.
 * `packages/data/src/contract-alignment.ts` fails the type check when a record
 * and its entity stop declaring the same fields. This package must stay
 * isomorphic, so it does not import the decorated classes.
 *
 * These are the initial canonical metadata entities. They describe sources,
 * the assets discovered in them, and the discovery runs. They hold metadata
 * only: never a credential, a connection string, a token, sampled data or a
 * personal data value.
 */

// ---------------------------------------------------------------------------
// Vocabularies
//
// The database stores these fields as bounded text, not as enumerations, so
// that a new provider, asset type or status does not need a schema change.
// The types below list the values this version of the app writes. Readers must
// tolerate other values: a record written by a newer version may carry one.
// ---------------------------------------------------------------------------

/** Source platforms known to this version. Other values are possible. */
export type KnownProviderType = 'microsoft-fabric';

/**
 * Kinds of asset that the Microsoft Fabric scanner writes in this version.
 * Other values are possible: a later version may write more.
 */
export type KnownAssetType =
  | 'workspace'
  | 'report'
  | 'dashboard'
  | 'semantic-model'
  | 'dataflow'
  | 'datamart';

/** Result of the most recent attempt to reach a source. */
export type ConnectionStatus = 'not-tested' | 'connected' | 'failed' | 'disabled';

/** How much of a source a discovery run covers. */
export type ScanMode = 'full' | 'incremental';

/** Lifecycle of a discovery run. */
export type ScanStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled';

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/** A source that can be catalogued, for example one Microsoft Fabric tenant. */
export interface MetadataSourceRecord {
  id: string;
  /** Source platform, for example `microsoft-fabric`. */
  providerType: string;
  displayName: string;
  /**
   * Identifies the source within its platform, for example a tenant or
   * workspace identifier or a host name. An identifier, never a credential.
   */
  sourceIdentifier: string;
  description?: string | null;
  /** A `ConnectionStatus` value. */
  connectionStatus: string;
  createdAt: Date;
  updatedAt: Date;
  lastSuccessfulDiscoveryAt?: Date | null;
  assets?: CatalogAssetRecord[];
  scanRuns?: ScanRunRecord[];
}

/** One metadata asset discovered in a source: a workspace, item, table, column. */
export interface CatalogAssetRecord {
  id: string;
  source_id: string;
  source?: MetadataSourceRecord;
  /** The identifier the source itself uses for the asset. */
  sourceAssetId: string;
  /**
   * The source's identifier of the containing asset, when there is one. It is
   * the source-native identifier, not a catalogue `id`, so a scanner can
   * record a child before its parent has been stored.
   */
  parentSourceAssetId?: string | null;
  /** Kind of asset, for example `workspace`, `lakehouse`, `table`. */
  assetType: string;
  displayName: string;
  fullyQualifiedName: string;
  description?: string | null;
  /** Where the asset sits in the source's hierarchy, as a readable path. */
  location?: string | null;
  /** When the source reports that the asset last changed. */
  sourceModifiedAt?: Date | null;
  /** When a discovery run last saw the asset. */
  lastDiscoveredAt: Date;
  /** True when the asset was not found by the latest discovery run. */
  isDeleted: boolean;
}

/** One discovery operation against a source. */
export interface ScanRunRecord {
  id: string;
  source_id: string;
  source?: MetadataSourceRecord;
  /** A `ScanMode` value. */
  scanMode: string;
  /** A `ScanStatus` value. */
  status: string;
  startedAt: Date;
  completedAt?: Date | null;
  assetsDiscovered: number;
  assetsUpdated: number;
  /** A short, sanitised summary. Never a stack trace or a data value. */
  errorSummary?: string | null;
  /**
   * What started the run: an opaque user identifier or the name of a process.
   * Never an email address or a display name.
   */
  initiatedBy?: string | null;
  /** The identifier the source's scanning service gave to the request. */
  providerScanId?: string | null;
  /** The state the source's scanning service last reported for the request. */
  providerStatus?: string | null;
}

/** Entity map that types `client.data.<Entity>` in the browser client. */
export type UniversalAppSchema = {
  MetadataSource: MetadataSourceRecord;
  CatalogAsset: CatalogAssetRecord;
  ScanRun: ScanRunRecord;
};
