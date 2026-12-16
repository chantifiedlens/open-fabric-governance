import {
  authenticated,
  date,
  entity,
  int,
  one,
  text,
  uuid,
} from '@microsoft/rayfin-core';

import { MetadataSource } from './MetadataSource.js';

/**
 * One discovery operation against a source.
 *
 * `errorSummary` is a short, sanitised summary. It must never hold a stack
 * trace, a credential or a data value from the source. `initiatedBy` holds an
 * opaque user identifier or the name of a process, never an email address or
 * a display name.
 *
 * `providerScanId` is the identifier that the source's own scanning service
 * gave to the request, and `providerStatus` the state it last reported. They
 * let a later operation continue a run that an earlier one started. Neither
 * is a credential: the identifier is useless without access to the source.
 *
 * Access: a shared, authenticated read-only record. See ADR 0004.
 */
@entity()
@authenticated('read')
export class ScanRun {
  @uuid() id!: string;
  @uuid() source_id!: string;
  @one(() => MetadataSource) source?: MetadataSource;
  @text({ min: 1, max: 32 }) scanMode!: string;
  @text({ min: 1, max: 32 }) status!: string;
  @date() startedAt!: Date;
  @date({ optional: true }) completedAt?: Date;
  @int({ min: 0 }) assetsDiscovered!: number;
  @int({ min: 0 }) assetsUpdated!: number;
  @text({ optional: true, max: 2000 }) errorSummary?: string;
  @text({ optional: true, max: 200 }) initiatedBy?: string;
  @text({ optional: true, max: 64 }) providerScanId?: string;
  @text({ optional: true, max: 32 }) providerStatus?: string;
}
