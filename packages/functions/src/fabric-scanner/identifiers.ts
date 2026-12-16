/**
 * Identifiers used by the Microsoft Fabric scanner.
 *
 * A catalogue asset is recognised across scans by the identifier that the
 * source gives it, so these functions must keep producing the same text for
 * the same workspace and item. Changing them would make the next scan create
 * every asset again.
 */

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The provider type stored on a source that is a Fabric workspace. */
export const FABRIC_PROVIDER_TYPE = 'microsoft-fabric';

/**
 * Returns the identifier in its canonical lower-case form, or `null` when the
 * value is not a UUID. Fabric and Power BI treat these identifiers as
 * case-insensitive, so one form is stored.
 */
export function parseUuid(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return UUID.test(trimmed) ? trimmed.toLowerCase() : null;
}

/** The catalogue identifier of a workspace: `workspace:<workspaceId>`. */
export function workspaceAssetId(workspaceId: string): string {
  return `workspace:${workspaceId}`;
}

/** The catalogue identifier of an item: `item:<workspaceId>:<itemId>`. */
export function itemAssetId(workspaceId: string, itemId: string): string {
  return `item:${workspaceId}:${itemId}`;
}