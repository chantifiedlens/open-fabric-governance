/**
 * End-to-end check of the data layer against the deployed data service.
 *
 * It creates synthetic records for all three entities through the app's own
 * data-access layer, reads, updates and deletes them, checks the
 * relationships and the database constraints, and removes everything it
 * created. It never changes or deletes a record that it did not create.
 *
 * This is a development tool. The app never imports it, so it is not part of
 * the production bundle, and it refuses to run outside a development session.
 * It uses the session of the signed-in developer: no credential is stored or
 * passed in.
 *
 * To run it, start `npm run dev:frontend`, wait for the app to sign in, and
 * enter this in the browser console:
 *
 *   (await import('/src/dev/persistence-check.ts')).runPersistenceCheck()
 *
 * See "Checking the data layer end to end" in docs/development/README.md.
 */
import {
  DataAccessError,
  createCatalogAsset,
  createMetadataSource,
  createScanRun,
  deleteCatalogAsset,
  deleteMetadataSource,
  deleteScanRun,
  getCatalogAsset,
  getMetadataSource,
  getScanRun,
  listCatalogAssets,
  listMetadataSources,
  listScanRuns,
  updateCatalogAsset,
  updateMetadataSource,
  updateScanRun,
} from '@/data';
import { getRayfinClient } from '@/lib/rayfin-client';

export interface CheckStep {
  entity: string;
  step: string;
  ok: boolean;
  detail: string;
}

export interface PersistenceReport {
  /** Marks every record of this run. */
  tag: string;
  passed: boolean;
  steps: CheckStep[];
  /** Records carrying the tag that remain after clean-up. Must be zero. */
  leftovers: number;
  /** True when the records that existed before are all still there. */
  othersUntouched: boolean;
}

/** The all-zero GUID: a synthetic identifier, not a real tenant. */
const SYNTHETIC_IDENTIFIER = '00000000-0000-0000-0000-000000000000';
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class CheckFailed extends Error {}

function expect(condition: boolean, message: string): asserts condition {
  if (!condition) throw new CheckFailed(message);
}

function sameMoment(actual: Date | null, expected: Date): boolean {
  return actual !== null && Math.abs(actual.getTime() - expected.getTime()) < 1000;
}

function reason(error: unknown): string {
  const cause = error instanceof DataAccessError ? error.cause : error;
  const text = cause instanceof Error ? cause.message : String(cause);
  return text.replace(/\s+/g, ' ').slice(0, 240);
}

/** Resolves to the reason of the rejection, or `null` when nothing failed. */
async function rejection(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    return reason(error);
  }
}

async function snapshot() {
  const [sources, assets, scanRuns] = await Promise.all([
    listMetadataSources(),
    listCatalogAssets(),
    listScanRuns(),
  ]);
  return { sources, assets, scanRuns };
}

export async function runPersistenceCheck(): Promise<PersistenceReport> {
  if (!import.meta.env.DEV) {
    throw new Error('The persistence check runs in a development session only.');
  }

  const tag = `ofg-check-${Date.now().toString(36)}`;
  const steps: CheckStep[] = [];
  const created = {
    scanRuns: [] as string[],
    assets: [] as string[],
    sources: [] as string[],
  };

  async function step(
    entity: string,
    name: string,
    run: () => Promise<string>
  ): Promise<void> {
    try {
      steps.push({ entity, step: name, ok: true, detail: await run() });
    } catch (error) {
      steps.push({
        entity,
        step: name,
        ok: false,
        detail: error instanceof CheckFailed ? error.message : reason(error),
      });
      throw error;
    }
  }

  const before = await snapshot();
  const idsBefore = [
    ...before.sources.items,
    ...before.assets.items,
    ...before.scanRuns.items,
  ].map((record) => record.id);

  let aborted = false;
  try {
    // ---- MetadataSource -------------------------------------------------
    let sourceId = '';
    let sourceCreatedAt = new Date(0);
    const sourceName = `${tag} source`;
    const renamedSource = `${tag} source (updated)`;
    const discoveredAt = new Date(Date.now() - 60_000);

    await step('MetadataSource', 'create', async () => {
      const source = await createMetadataSource({
        providerType: 'microsoft-fabric',
        displayName: sourceName,
        sourceIdentifier: SYNTHETIC_IDENTIFIER,
        description: 'Synthetic record of the persistence check.',
      });
      created.sources.push(source.id);
      sourceId = source.id;
      expect(UUID.test(source.id), `unexpected identifier "${source.id}"`);
      return `created ${source.id}`;
    });

    await step('MetadataSource', 'read', async () => {
      const source = await getMetadataSource(sourceId);
      expect(source !== null, 'the created source was not found');
      expect(source.displayName === sourceName, 'displayName differs');
      expect(source.providerType === 'microsoft-fabric', 'providerType differs');
      expect(
        source.sourceIdentifier === SYNTHETIC_IDENTIFIER,
        'sourceIdentifier differs'
      );
      expect(
        source.description === 'Synthetic record of the persistence check.',
        'description differs'
      );
      expect(source.connectionStatus === 'not-tested', 'status differs');
      expect(source.lastSuccessfulDiscoveryAt === null, 'date should be empty');
      expect(
        source.createdAt !== null &&
          Math.abs(Date.now() - source.createdAt.getTime()) < 120_000,
        `createdAt is not the time of creation: ${String(source.createdAt?.toISOString())}`
      );
      sourceCreatedAt = source.createdAt;

      // A date without a time zone would be read as local time and shift.
      const client = await getRayfinClient();
      const raw = await client.data.MetadataSource.select(['createdAt'])
        .where({ id: { eq: sourceId } })
        .findFirst();
      const wire = raw?.createdAt;
      expect(
        wire instanceof Date ||
          (typeof wire === 'string' && /(Z|[+-]\d\d:?\d\d)$/.test(wire)),
        `the data service returned a date without a time zone: ${String(wire)}`
      );
      const listed = (await listMetadataSources()).items.some(
        (candidate) => candidate.id === sourceId
      );
      expect(listed, 'the source is missing from the list');
      return 'all fields read back as written; present in the list; dates carry a time zone';
    });

    await step('MetadataSource', 'update', async () => {
      const updated = await updateMetadataSource(sourceId, {
        displayName: renamedSource,
        connectionStatus: 'connected',
        description: null,
        lastSuccessfulDiscoveryAt: discoveredAt,
      });
      expect(updated.id === sourceId, 'another record was returned');
      return 'displayName, connectionStatus, description, lastSuccessfulDiscoveryAt';
    });

    await step('MetadataSource', 'read after update', async () => {
      const source = await getMetadataSource(sourceId);
      expect(source !== null, 'the updated source was not found');
      expect(source.displayName === renamedSource, 'displayName not updated');
      expect(source.connectionStatus === 'connected', 'status not updated');
      expect(source.description === null, 'description not cleared');
      expect(
        sameMoment(source.lastSuccessfulDiscoveryAt, discoveredAt),
        `lastSuccessfulDiscoveryAt differs: ${String(source.lastSuccessfulDiscoveryAt?.toISOString())} vs ${discoveredAt.toISOString()}`
      );
      expect(
        sameMoment(source.createdAt, sourceCreatedAt),
        'createdAt changed'
      );
      expect(
        source.updatedAt !== null &&
          source.updatedAt.getTime() >= sourceCreatedAt.getTime(),
        'updatedAt did not advance'
      );
      expect(
        source.sourceIdentifier === SYNTHETIC_IDENTIFIER,
        'an untouched field changed'
      );
      return 'updated values read back; untouched fields unchanged';
    });

    // ---- CatalogAsset ---------------------------------------------------
    let parentAssetId = '';
    let childAssetId = '';
    const rediscoveredAt = new Date(Date.now() - 30_000);

    await step('CatalogAsset', 'create', async () => {
      const parent = await createCatalogAsset({
        sourceId,
        sourceAssetId: `${tag}-workspace`,
        assetType: 'workspace',
        displayName: `${tag} workspace`,
        fullyQualifiedName: `${tag} workspace`,
      });
      created.assets.push(parent.id);
      parentAssetId = parent.id;
      const child = await createCatalogAsset({
        sourceId,
        sourceAssetId: `${tag}-lakehouse`,
        parentSourceAssetId: `${tag}-workspace`,
        assetType: 'lakehouse',
        displayName: `${tag} lakehouse`,
        fullyQualifiedName: `${tag} workspace/${tag} lakehouse`,
        location: `${tag} workspace`,
        description: 'Synthetic record of the persistence check.',
      });
      created.assets.push(child.id);
      childAssetId = child.id;
      return `created ${parent.id} and ${child.id}`;
    });

    await step('CatalogAsset', 'read', async () => {
      const child = await getCatalogAsset(childAssetId);
      expect(child !== null, 'the created asset was not found');
      expect(child.sourceId === sourceId, 'source_id differs');
      expect(child.sourceAssetId === `${tag}-lakehouse`, 'sourceAssetId differs');
      expect(
        child.parentSourceAssetId === `${tag}-workspace`,
        'parentSourceAssetId differs'
      );
      expect(child.assetType === 'lakehouse', 'assetType differs');
      expect(child.displayName === `${tag} lakehouse`, 'displayName differs');
      expect(
        child.fullyQualifiedName === `${tag} workspace/${tag} lakehouse`,
        'fullyQualifiedName differs'
      );
      expect(child.location === `${tag} workspace`, 'location differs');
      expect(child.isDeleted === false, 'isDeleted is not false');
      expect(child.sourceModifiedAt === null, 'date should be empty');
      expect(child.lastDiscoveredAt !== null, 'lastDiscoveredAt is missing');
      const parent = await getCatalogAsset(parentAssetId);
      expect(parent !== null, 'the parent asset was not found');
      expect(parent.parentSourceAssetId === null, 'parent should be top level');
      expect(parent.location === null, 'location should be empty');
      return 'all fields of both assets read back as written';
    });

    await step('CatalogAsset', 'update', async () => {
      const updated = await updateCatalogAsset(childAssetId, {
        displayName: `${tag} lakehouse (updated)`,
        location: null,
        isDeleted: true,
        lastDiscoveredAt: rediscoveredAt,
      });
      expect(updated.id === childAssetId, 'another record was returned');
      return 'displayName, location, isDeleted, lastDiscoveredAt';
    });

    await step('CatalogAsset', 'read after update', async () => {
      const child = await getCatalogAsset(childAssetId);
      expect(child !== null, 'the updated asset was not found');
      expect(
        child.displayName === `${tag} lakehouse (updated)`,
        'displayName not updated'
      );
      expect(child.location === null, 'location not cleared');
      expect(child.isDeleted === true, 'isDeleted not updated');
      expect(
        sameMoment(child.lastDiscoveredAt, rediscoveredAt),
        'lastDiscoveredAt not updated'
      );
      expect(child.assetType === 'lakehouse', 'an untouched field changed');
      expect(
        child.description === 'Synthetic record of the persistence check.',
        'an untouched field changed'
      );
      const parent = await getCatalogAsset(parentAssetId);
      expect(parent?.isDeleted === false, 'the other asset changed');
      return 'updated values read back; the other asset unchanged';
    });

    // ---- ScanRun --------------------------------------------------------
    let scanRunId = '';
    const completedAt = new Date();

    await step('ScanRun', 'create', async () => {
      const run = await createScanRun({
        sourceId,
        scanMode: 'full',
        initiatedBy: `${tag}-process`,
      });
      created.scanRuns.push(run.id);
      scanRunId = run.id;
      return `created ${run.id}`;
    });

    await step('ScanRun', 'read', async () => {
      const run = await getScanRun(scanRunId);
      expect(run !== null, 'the created scan run was not found');
      expect(run.sourceId === sourceId, 'source_id differs');
      expect(run.scanMode === 'full', 'scanMode differs');
      expect(run.status === 'queued', 'status differs');
      expect(run.assetsDiscovered === 0, 'assetsDiscovered differs');
      expect(run.assetsUpdated === 0, 'assetsUpdated differs');
      expect(run.completedAt === null, 'completedAt should be empty');
      expect(run.errorSummary === null, 'errorSummary should be empty');
      expect(run.initiatedBy === `${tag}-process`, 'initiatedBy differs');
      expect(run.startedAt !== null, 'startedAt is missing');
      return 'all fields read back as written';
    });

    await step('ScanRun', 'update', async () => {
      const updated = await updateScanRun(scanRunId, {
        status: 'succeeded',
        completedAt,
        assetsDiscovered: 2,
        assetsUpdated: 1,
      });
      expect(updated.id === scanRunId, 'another record was returned');
      return 'status, completedAt, assetsDiscovered, assetsUpdated';
    });

    await step('ScanRun', 'read after update', async () => {
      const run = await getScanRun(scanRunId);
      expect(run !== null, 'the updated scan run was not found');
      expect(run.status === 'succeeded', 'status not updated');
      expect(sameMoment(run.completedAt, completedAt), 'completedAt differs');
      expect(run.assetsDiscovered === 2, 'assetsDiscovered not updated');
      expect(run.assetsUpdated === 1, 'assetsUpdated not updated');
      expect(run.scanMode === 'full', 'an untouched field changed');
      expect(
        run.initiatedBy === `${tag}-process`,
        'an untouched field changed'
      );
      return 'updated values read back; untouched fields unchanged';
    });

    // ---- Relationships and constraints ----------------------------------
    await step('Relationships', 'asset and scan run to their source', async () => {
      const asset = await getCatalogAsset(childAssetId);
      const run = await getScanRun(scanRunId);
      expect(
        asset?.sourceDisplayName === renamedSource,
        `the asset reports the source "${String(asset?.sourceDisplayName)}"`
      );
      expect(
        run?.sourceDisplayName === renamedSource,
        `the scan run reports the source "${String(run?.sourceDisplayName)}"`
      );
      return 'both resolve the current name of their source';
    });

    await step('Relationships', 'records by source', async () => {
      const assets = await listCatalogAssets({ sourceId });
      const runs = await listScanRuns({ sourceId });
      expect(
        assets.items.length === 2 &&
          assets.items.every((asset) => created.assets.includes(asset.id)),
        `expected the two assets of the check, found ${assets.items.length}`
      );
      expect(
        runs.items.length === 1 && runs.items[0]?.id === scanRunId,
        `expected the one scan run of the check, found ${runs.items.length}`
      );
      return 'the source filter returns exactly its 2 assets and 1 scan run';
    });

    await step('Relationships', 'source to its assets and scan runs', async () => {
      const client = await getRayfinClient();
      const source = await client.data.MetadataSource.select([
        'id',
        'assets[].id',
        'scanRuns[].id',
      ])
        .where({ id: { eq: sourceId } })
        .findFirst();
      const assetIds = (source?.assets ?? []).map((asset) => asset.id).sort();
      const runIds = (source?.scanRuns ?? []).map((run) => run.id);
      expect(
        JSON.stringify(assetIds) === JSON.stringify([...created.assets].sort()),
        `the source lists ${assetIds.length} assets`
      );
      expect(
        runIds.length === 1 && runIds[0] === scanRunId,
        `the source lists ${runIds.length} scan runs`
      );
      return 'the source lists its 2 assets and 1 scan run';
    });

    await step('Relationships', 'asset without an existing source', async () => {
      let strayId: string | null = null;
      const refused = await rejection(async () => {
        const stray = await createCatalogAsset({
          sourceId: crypto.randomUUID(),
          sourceAssetId: `${tag}-stray`,
          assetType: 'workspace',
          displayName: `${tag} stray`,
          fullyQualifiedName: `${tag} stray`,
        });
        strayId = stray.id;
        created.assets.push(stray.id);
      });
      expect(
        refused !== null,
        `an asset was stored for a source that does not exist (${String(strayId)})`
      );
      return `refused by the data service: ${refused}`;
    });

    await step('Relationships', 'source that still has records', async () => {
      const refused = await rejection(() => deleteMetadataSource(sourceId));
      const stillThere = await getMetadataSource(sourceId);
      expect(
        refused !== null && stillThere !== null,
        refused === null
          ? 'the source was deleted although assets and scan runs refer to it'
          : 'the delete was refused but the source is gone'
      );
      return `delete refused, source kept: ${refused}`;
    });

    await step('Constraints', 'negative asset count', async () => {
      const client = await getRayfinClient();
      const refused = await rejection(() =>
        client.data.ScanRun.update({ id: scanRunId }, { assetsDiscovered: -1 })
      );
      const run = await getScanRun(scanRunId);
      expect(
        refused !== null && run?.assetsDiscovered === 2,
        'the database accepted a negative asset count'
      );
      return `refused by the database, value unchanged: ${refused}`;
    });

    // ---- Delete ---------------------------------------------------------
    await step('ScanRun', 'delete', async () => {
      await deleteScanRun(scanRunId);
      return `deleted ${scanRunId}`;
    });

    await step('ScanRun', 'confirm gone', async () => {
      expect((await getScanRun(scanRunId)) === null, 'the scan run still exists');
      const runs = await listScanRuns({ sourceId });
      expect(runs.items.length === 0, 'the source still lists a scan run');
      return 'not found by identifier or by source';
    });

    await step('CatalogAsset', 'delete', async () => {
      await deleteCatalogAsset(childAssetId);
      await deleteCatalogAsset(parentAssetId);
      return `deleted ${childAssetId} and ${parentAssetId}`;
    });

    await step('CatalogAsset', 'confirm gone', async () => {
      expect(
        (await getCatalogAsset(childAssetId)) === null &&
          (await getCatalogAsset(parentAssetId)) === null,
        'an asset still exists'
      );
      const assets = await listCatalogAssets({ sourceId });
      expect(assets.items.length === 0, 'the source still lists an asset');
      return 'not found by identifier or by source';
    });

    await step('MetadataSource', 'delete', async () => {
      await deleteMetadataSource(sourceId);
      return `deleted ${sourceId}`;
    });

    await step('MetadataSource', 'confirm gone', async () => {
      expect(
        (await getMetadataSource(sourceId)) === null,
        'the source still exists'
      );
      const listed = (await listMetadataSources()).items.some(
        (candidate) => candidate.id === sourceId
      );
      expect(!listed, 'the source is still in the list');
      return 'not found by identifier or in the list';
    });
  } catch {
    aborted = true;
  } finally {
    // Remove whatever this run created and has not removed, children first.
    // A record that is already gone makes the delete fail; that is expected.
    for (const id of created.scanRuns) await rejection(() => deleteScanRun(id));
    for (const id of created.assets) {
      await rejection(() => deleteCatalogAsset(id));
    }
    for (const id of created.sources) {
      await rejection(() => deleteMetadataSource(id));
    }
  }

  const after = await snapshot();
  const idsAfter = new Set(
    [...after.sources.items, ...after.assets.items, ...after.scanRuns.items].map(
      (record) => record.id
    )
  );
  const carriesTag = (...values: (string | null)[]) =>
    values.some((value) => value?.includes(tag));
  const leftovers =
    after.sources.items.filter((source) => carriesTag(source.displayName))
      .length +
    after.assets.items.filter((asset) =>
      carriesTag(asset.displayName, asset.sourceAssetId)
    ).length +
    after.scanRuns.items.filter((run) => carriesTag(run.initiatedBy)).length;
  const othersUntouched =
    idsBefore.every((id) => idsAfter.has(id)) &&
    idsAfter.size === idsBefore.length;

  steps.push({
    entity: 'Clean-up',
    step: 'no record of this run remains',
    ok: leftovers === 0,
    detail: `${leftovers} tagged records remain`,
  });
  steps.push({
    entity: 'Clean-up',
    step: 'other records untouched',
    ok: othersUntouched,
    detail: `${idsBefore.length} records before, ${idsAfter.size} after`,
  });

  const report: PersistenceReport = {
    tag,
    passed: !aborted && steps.every((entry) => entry.ok),
    steps,
    leftovers,
    othersUntouched,
  };
  console.table(steps);
  return report;
}