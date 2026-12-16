import {
  authenticated,
  boolean,
  date,
  entity,
  one,
  text,
  uuid,
} from '@microsoft/rayfin-core';

import { MetadataSource } from './MetadataSource.js';

/**
 * One metadata asset discovered in a source: a workspace, an item, a table, a
 * column.
 *
 * The hierarchy is recorded with `parentSourceAssetId`, the identifier that
 * the source uses for the containing asset. It is deliberately not a
 * relationship to another `CatalogAsset`: a scanner can then store a child
 * before its parent, and the model stays free of self-referencing foreign
 * keys.
 *
 * This entity describes assets. It must never hold sampled data or a personal
 * data value.
 *
 * Access: a shared, authenticated read-only record. See ADR 0004.
 */
@entity()
@authenticated('read')
export class CatalogAsset {
  @uuid() id!: string;
  @uuid() source_id!: string;
  @one(() => MetadataSource) source?: MetadataSource;
  @text({ min: 1, max: 450 }) sourceAssetId!: string;
  @text({ optional: true, max: 450 }) parentSourceAssetId?: string;
  @text({ min: 1, max: 64 }) assetType!: string;
  @text({ min: 1, max: 400 }) displayName!: string;
  @text({ min: 1, max: 2000 }) fullyQualifiedName!: string;
  @text({ optional: true, max: 2000 }) description?: string;
  @text({ optional: true, max: 2000 }) location?: string;
  @date({ optional: true }) sourceModifiedAt?: Date;
  @date() lastDiscoveredAt!: Date;
  @boolean() isDeleted!: boolean;
}
