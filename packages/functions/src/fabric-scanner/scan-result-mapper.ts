/**
 * Turns a scan result of the Microsoft scanner APIs into catalogue assets.
 *
 * A scan result can hold much more than this project wants to keep: e-mail
 * addresses of owners and editors, access lists, expressions, data source
 * connection details. This module therefore works by allowlist. It reads
 * only the properties named below and copies nothing else, so a property that
 * the service adds later is ignored until someone adds it here on purpose.
 *
 * Read from a workspace: `id`, `name`, `description`.
 * Read from an item: its identifier, its name, `description` and the time it
 * was last modified, where the collection has them.
 *
 * A collection that is not listed in `ITEM_COLLECTIONS` is not stored. Its
 * name, the number of its entries and the names of their properties are
 * reported, so that support can be added from facts.
 */
import type { UnsupportedCollection } from './contracts.js';
import { FIELD_LIMITS } from './field-limits.js';
import { itemAssetId, parseUuid, workspaceAssetId } from './identifiers.js';

interface ItemCollection {
  /** The asset type stored for an entry of the collection. */
  assetType: string;
  /** The property that holds the identifier of an entry. */
  idField: string;
  /** The property that holds the name of an entry. */
  nameField: string;
  /** The property that holds the description, when the collection has one. */
  descriptionField?: string;
  /** The property that holds the last modification time, when there is one. */
  modifiedField?: string;
}

/**
 * The collections of a workspace that are stored, by the name the scanning
 * service gives them. These five are the collections that Microsoft documents
 * for the scan result. A collection for another item type is added here once
 * a real result has shown its name and the properties of its entries.
 */
export const ITEM_COLLECTIONS: Readonly<Record<string, ItemCollection>> = {
  reports: {
    assetType: 'report',
    idField: 'id',
    nameField: 'name',
    descriptionField: 'description',
    modifiedField: 'modifiedDateTime',
  },
  dashboards: {
    assetType: 'dashboard',
    idField: 'id',
    nameField: 'displayName',
  },
  datasets: {
    assetType: 'semantic-model',
    idField: 'id',
    nameField: 'name',
    descriptionField: 'description',
  },
  dataflows: {
    assetType: 'dataflow',
    idField: 'objectId',
    nameField: 'name',
    descriptionField: 'description',
    modifiedField: 'modifiedDateTime',
  },
  datamarts: {
    assetType: 'datamart',
    idField: 'id',
    nameField: 'name',
    descriptionField: 'description',
    modifiedField: 'modifiedDateTime',
  },
};

/**
 * Collections of a workspace that hold people or labels, not items. They are
 * never read and never reported.
 */
const NON_ITEM_COLLECTIONS = new Set(['users', 'tags']);

const MAX_REPORTED_COLLECTIONS = 50;
const MAX_REPORTED_FIELDS = 40;
const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export interface MappedAsset {
  sourceAssetId: string;
  parentSourceAssetId: string | null;
  assetType: string;
  displayName: string;
  fullyQualifiedName: string;
  description: string | null;
  location: string | null;
  sourceModifiedAt: Date | null;
}

export interface MappedWorkspace {
  workspaceId: string;
  /** The name the source gives the workspace. */
  name: string;
  /** The workspace first, then its items in the order of the result. */
  assets: MappedAsset[];
  /** Entries of stored collections that had no usable identifier, or twice. */
  itemsSkipped: number;
  unsupportedCollections: UnsupportedCollection[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A text value that is safe to store: control characters removed, trimmed
 * and no longer than its field. Returns `null` when nothing is left.
 */
function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (cleaned.length === 0) return null;
  if (cleaned.length <= max) return cleaned;
  // Do not end on half of a surrogate pair.
  const cut = cleaned.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/**
 * Parses a time of the scanning service. Some of its properties carry no
 * time zone; those are in UTC, so they must not be read as local time.
 */
function toDate(value: unknown): Date | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const parsed = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function describeUnsupported(
  name: string,
  entries: readonly unknown[]
): UnsupportedCollection {
  const fields = new Set<string>();
  for (const entry of entries) {
    if (!isRecord(entry)) continue;
    for (const field of Object.keys(entry)) {
      if (NAME.test(field)) fields.add(field);
    }
    if (fields.size >= MAX_REPORTED_FIELDS) break;
  }
  return {
    name,
    count: entries.length,
    fields: [...fields].sort().slice(0, MAX_REPORTED_FIELDS),
  };
}

/**
 * Maps the part of a scan result that describes one workspace.
 *
 * Returns `null` when the result holds no workspace with this identifier,
 * which is what the service answers for a workspace that does not exist.
 */
export function mapScanResult(
  result: unknown,
  workspaceId: string
): MappedWorkspace | null {
  if (!isRecord(result) || !Array.isArray(result.workspaces)) return null;
  const workspace = result.workspaces.find(
    (candidate): candidate is Record<string, unknown> =>
      isRecord(candidate) && parseUuid(candidate.id) === workspaceId
  );
  if (!workspace) return null;

  // A workspace always has a name in the source. If the result has none, the
  // identifier stands in for it: it is a fact, where a made-up name is not.
  const workspaceName =
    cleanText(workspace.name, FIELD_LIMITS.source.displayName) ?? workspaceId;
  const parentId = workspaceAssetId(workspaceId);

  const assets: MappedAsset[] = [
    {
      sourceAssetId: parentId,
      parentSourceAssetId: null,
      assetType: 'workspace',
      displayName: workspaceName,
      fullyQualifiedName: workspaceName,
      description: cleanText(
        workspace.description,
        FIELD_LIMITS.asset.description
      ),
      location: null,
      sourceModifiedAt: null,
    },
  ];
  const seen = new Set<string>([parentId]);
  const unsupportedCollections: UnsupportedCollection[] = [];
  let itemsSkipped = 0;

  for (const [collectionName, entries] of Object.entries(workspace)) {
    if (
      !Array.isArray(entries) ||
      NON_ITEM_COLLECTIONS.has(collectionName.toLowerCase())
    ) {
      continue;
    }
    const collection = Object.hasOwn(ITEM_COLLECTIONS, collectionName)
      ? ITEM_COLLECTIONS[collectionName]
      : undefined;
    if (!collection) {
      if (
        entries.length > 0 &&
        NAME.test(collectionName) &&
        unsupportedCollections.length < MAX_REPORTED_COLLECTIONS
      ) {
        unsupportedCollections.push(
          describeUnsupported(collectionName, entries)
        );
      }
      continue;
    }

    for (const entry of entries) {
      const itemId = isRecord(entry) ? parseUuid(entry[collection.idField]) : null;
      if (!isRecord(entry) || !itemId) {
        itemsSkipped += 1;
        continue;
      }
      const sourceAssetId = itemAssetId(workspaceId, itemId);
      if (seen.has(sourceAssetId)) {
        itemsSkipped += 1;
        continue;
      }
      seen.add(sourceAssetId);

      const displayName =
        cleanText(entry[collection.nameField], FIELD_LIMITS.asset.displayName) ??
        itemId;
      assets.push({
        sourceAssetId,
        parentSourceAssetId: parentId,
        assetType: collection.assetType,
        displayName,
        fullyQualifiedName: cleanText(
          `${workspaceName}/${displayName}`,
          FIELD_LIMITS.asset.fullyQualifiedName
        ) as string,
        description: collection.descriptionField
          ? cleanText(
              entry[collection.descriptionField],
              FIELD_LIMITS.asset.description
            )
          : null,
        location: workspaceName,
        sourceModifiedAt: collection.modifiedField
          ? toDate(entry[collection.modifiedField])
          : null,
      });
    }
  }

  unsupportedCollections.sort((a, b) => a.name.localeCompare(b.name));
  return {
    workspaceId,
    name: workspaceName,
    assets,
    itemsSkipped,
    unsupportedCollections,
  };
}
