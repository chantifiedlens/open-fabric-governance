import type { ScanMode, ScanStatus } from '@rayfin-app/shared';

import { getRayfinClient, type AppClient } from '@/lib/rayfin-client';

import type { NewScanRun, ScanRun, ScanRunChanges } from './catalogue.types';
import { DataAccessError, guarded } from './data-access-error';
import { FIELD_LIMITS } from './field-limits';
import { toCount, toDate, toOptionalText, toText } from './normalise';
import { PAGE_SIZE, readAllPages, type Listing } from './paging';
import {
  optionalDate,
  optionalText,
  requireCount,
  requireDate,
  requireId,
} from './validation';

const LIMITS = FIELD_LIMITS.ScanRun;

const SCAN_MODES: readonly ScanMode[] = ['full', 'incremental'];
const SCAN_STATUSES: readonly ScanStatus[] = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled',
];

function requireOneOf<T extends string>(
  label: string,
  value: unknown,
  allowed: readonly T[]
): T {
  if (!allowed.includes(value as T)) {
    throw new DataAccessError(
      'validation',
      `${label} must be one of: ${allowed.join(', ')}.`
    );
  }
  return value as T;
}

interface ScanRunRow {
  id: string;
  source_id?: unknown;
  source?: { displayName?: unknown } | null;
  scanMode?: unknown;
  status?: unknown;
  startedAt?: unknown;
  completedAt?: unknown;
  assetsDiscovered?: unknown;
  assetsUpdated?: unknown;
  errorSummary?: unknown;
  initiatedBy?: unknown;
  providerScanId?: unknown;
  providerStatus?: unknown;
}

function toScanRun(row: ScanRunRow): ScanRun {
  return {
    id: row.id,
    sourceId: toText(row.source_id),
    sourceDisplayName: toOptionalText(row.source?.displayName),
    scanMode: toText(row.scanMode),
    status: toText(row.status),
    startedAt: toDate(row.startedAt),
    completedAt: toDate(row.completedAt),
    assetsDiscovered: toCount(row.assetsDiscovered),
    assetsUpdated: toCount(row.assetsUpdated),
    errorSummary: toOptionalText(row.errorSummary),
    initiatedBy: toOptionalText(row.initiatedBy),
    providerScanId: toOptionalText(row.providerScanId),
    providerStatus: toOptionalText(row.providerStatus),
  };
}

function selectScanRuns(client: AppClient) {
  return client.data.ScanRun.select([
    'id',
    'source_id',
    'source.displayName',
    'scanMode',
    'status',
    'startedAt',
    'completedAt',
    'assetsDiscovered',
    'assetsUpdated',
    'errorSummary',
    'initiatedBy',
    'providerScanId',
    'providerStatus',
  ]);
}

export interface ScanRunFilter {
  /** Only the runs against this source. */
  sourceId?: string;
}

/** Discovery runs, most recent first, optionally for one source. */
export function listScanRuns(
  filter: ScanRunFilter = {}
): Promise<Listing<ScanRun>> {
  return guarded('load the scan history', async () => {
    const sourceId =
      filter.sourceId === undefined
        ? undefined
        : requireId('The source', filter.sourceId);
    const client = await getRayfinClient();
    const listing = await readAllPages((cursor) => {
      const selection = selectScanRuns(client);
      const query = (
        sourceId
          ? selection.where({ source_id: { eq: sourceId } })
          : selection
      )
        .orderBy({ startedAt: 'desc' })
        .first(PAGE_SIZE);
      return (cursor ? query.after(cursor) : query).executePaginated();
    });
    return { ...listing, items: listing.items.map(toScanRun) };
  });
}

/** One run, or `null` when no run has this identifier. */
export function getScanRun(id: string): Promise<ScanRun | null> {
  return guarded('load the scan', async () => {
    const client = await getRayfinClient();
    const row = await selectScanRuns(client)
      .where({ id: { eq: requireId('The scan', id) } })
      .findFirst();
    return row ? toScanRun(row) : null;
  });
}

/**
 * Records the start of a discovery run. `initiatedBy` is an opaque user
 * identifier or a process name, never an email address or a display name.
 */
export function createScanRun(input: NewScanRun): Promise<ScanRun> {
  return guarded('save the scan', async () => {
    const initiatedBy = optionalText(
      'Initiated by',
      input.initiatedBy,
      LIMITS.initiatedBy
    );
    const record = {
      source_id: requireId('The source', input.sourceId),
      scanMode: requireOneOf('Scan mode', input.scanMode, SCAN_MODES),
      status: requireOneOf(
        'Scan status',
        input.status ?? 'queued',
        SCAN_STATUSES
      ),
      startedAt:
        input.startedAt === undefined
          ? new Date()
          : requireDate('Start date', input.startedAt),
      assetsDiscovered: 0,
      assetsUpdated: 0,
      ...(initiatedBy ? { initiatedBy } : {}),
    };

    const client = await getRayfinClient();
    const created = await client.data.ScanRun.create(record);
    return toScanRun({ ...record, ...created });
  });
}

/**
 * Records the progress or the outcome of a run and returns the stored record.
 * `errorSummary` is a short, sanitised summary: never a stack trace or a value
 * read from the source.
 */
export function updateScanRun(
  id: string,
  changes: ScanRunChanges
): Promise<ScanRun> {
  return guarded('save the scan', async () => {
    const scanRunId = requireId('The scan', id);
    const completedAt = optionalDate('Completion date', changes.completedAt);
    const errorSummary = optionalText(
      'Error summary',
      changes.errorSummary,
      LIMITS.errorSummary
    );

    const patch = {
      ...(changes.status !== undefined && {
        status: requireOneOf('Scan status', changes.status, SCAN_STATUSES),
      }),
      ...(changes.assetsDiscovered !== undefined && {
        assetsDiscovered: requireCount(
          'Assets discovered',
          changes.assetsDiscovered
        ),
      }),
      ...(changes.assetsUpdated !== undefined && {
        assetsUpdated: requireCount('Assets updated', changes.assetsUpdated),
      }),
      ...(completedAt !== undefined && { completedAt }),
      ...(errorSummary !== undefined && { errorSummary }),
    };
    if (Object.keys(patch).length === 0) {
      throw new DataAccessError('validation', 'There is nothing to change.');
    }

    const client = await getRayfinClient();
    await client.data.ScanRun.update({ id: scanRunId }, patch);
    const row = await selectScanRuns(client)
      .where({ id: { eq: scanRunId } })
      .findFirst();
    if (!row) {
      throw new DataAccessError('not-found', 'The scan no longer exists.');
    }
    return toScanRun(row);
  });
}

/** Removes a run from the history. */
export function deleteScanRun(id: string): Promise<void> {
  return guarded('remove the scan', async () => {
    const client = await getRayfinClient();
    await client.data.ScanRun.delete({ id: requireId('The scan', id) });
  });
}