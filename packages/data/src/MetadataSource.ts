import {
  authenticated,
  date,
  entity,
  many,
  text,
  uuid,
} from '@microsoft/rayfin-core';

import { CatalogAsset } from './CatalogAsset.js';
import { ScanRun } from './ScanRun.js';

/**
 * A source that can be catalogued, for example one Microsoft Fabric tenant.
 *
 * Access: a shared, authenticated read-only record. There is no per-user
 * ownership, and ordinary clients cannot create, update or delete it. The app
 * is also reachable only through Fabric sign-in and Fabric item permissions.
 * See ADR 0004 for the security constraint and follow-up work.
 *
 * `sourceIdentifier` identifies the source. It must never hold a credential,
 * a connection string or a token, and no field of this entity may.
 *
 * Every text field has an explicit `max`: an unbounded text column breaks the
 * generated data API on MSSQL.
 */
@entity()
@authenticated('read')
export class MetadataSource {
  @uuid() id!: string;
  @text({ min: 1, max: 64 }) providerType!: string;
  @text({ min: 1, max: 200 }) displayName!: string;
  @text({ min: 1, max: 400 }) sourceIdentifier!: string;
  @text({ optional: true, max: 2000 }) description?: string;
  @text({ min: 1, max: 32 }) connectionStatus!: string;
  @date() createdAt!: Date;
  @date() updatedAt!: Date;
  @date({ optional: true }) lastSuccessfulDiscoveryAt?: Date;
  @many(() => CatalogAsset) assets?: CatalogAsset[];
  @many(() => ScanRun) scanRuns?: ScanRun[];
}
