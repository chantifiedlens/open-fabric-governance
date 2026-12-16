import { describe, expect, it } from 'vitest';

import {
  itemAssetId,
  parseUuid,
  workspaceAssetId,
} from '../src/fabric-scanner/identifiers.js';
import { describeIdentity } from '../src/fabric-scanner/identity.js';
import {
  ITEM_COLLECTIONS,
  mapScanResult,
} from '../src/fabric-scanner/scan-result-mapper.js';
import {
  DASHBOARD_ID,
  DATAFLOW_ID,
  DATAMART_ID,
  DATASET_ID,
  EXPECTED_ASSETS,
  OTHER_WORKSPACE_ID,
  REPORT_ID,
  WORKSPACE_ID,
  scanResult,
} from './fixtures/scan-result.js';

function token(claims: Record<string, unknown>): string {
  const part = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'none' })}.${part(claims)}.signature`;
}

describe('identifiers', () => {
  it('accepts a GUID in any case and returns it in lower case', () => {
    expect(parseUuid('  11111111-AAAA-4111-8111-11111111BBBB ')).toBe(
      '11111111-aaaa-4111-8111-11111111bbbb'
    );
  });

  it.each([
    '',
    'not-a-guid',
    '11111111-1111-4111-8111-11111111111',
    '11111111-1111-4111-8111-111111111111/extra',
    "11111111-1111-4111-8111-111111111111' OR 1=1",
    undefined,
    null,
    42,
    ['11111111-1111-4111-8111-111111111111'],
  ])('rejects %j', (value) => {
    expect(parseUuid(value)).toBeNull();
  });

  it('builds identifiers that stay the same from scan to scan', () => {
    expect(workspaceAssetId(WORKSPACE_ID)).toBe(`workspace:${WORKSPACE_ID}`);
    expect(itemAssetId(WORKSPACE_ID, REPORT_ID)).toBe(
      `item:${WORKSPACE_ID}:${REPORT_ID}`
    );
  });
});

describe('describeIdentity', () => {
  it('recognises an application and a person from the token', () => {
    expect(describeIdentity(token({ idtyp: 'app' }))).toBe('application');
    expect(describeIdentity(token({ roles: ['Tenant.Read.All'] }))).toBe(
      'application'
    );
    expect(describeIdentity(token({ idtyp: 'user' }))).toBe('user');
    expect(describeIdentity(token({ scp: 'Tenant.Read.All' }))).toBe('user');
  });

  it('says so when the token cannot be read', () => {
    expect(describeIdentity('opaque')).toBe('unknown');
    expect(describeIdentity('')).toBe('unknown');
    expect(describeIdentity('a.bm90IGpzb24.c')).toBe('unknown');
  });
});

describe('mapScanResult', () => {
  it('maps the requested workspace and its supported items', () => {
    const mapped = mapScanResult(scanResult(), WORKSPACE_ID);

    expect(mapped?.workspaceId).toBe(WORKSPACE_ID);
    expect(mapped?.name).toBe('Synthetic workspace');
    expect(mapped?.assets).toHaveLength(EXPECTED_ASSETS);
    expect(mapped?.assets[0]).toEqual({
      sourceAssetId: `workspace:${WORKSPACE_ID}`,
      parentSourceAssetId: null,
      assetType: 'workspace',
      displayName: 'Synthetic workspace',
      fullyQualifiedName: 'Synthetic workspace',
      description: 'A workspace that exists only in this test.',
      location: null,
      sourceModifiedAt: null,
    });
    expect(
      mapped?.assets.slice(1).map((asset) => [
        asset.assetType,
        asset.sourceAssetId,
        asset.displayName,
      ])
    ).toEqual([
      ['report', `item:${WORKSPACE_ID}:${REPORT_ID}`, 'Synthetic report'],
      [
        'dashboard',
        `item:${WORKSPACE_ID}:${DASHBOARD_ID}`,
        'Synthetic dashboard',
      ],
      [
        'semantic-model',
        `item:${WORKSPACE_ID}:${DATASET_ID}`,
        'Synthetic model',
      ],
      ['dataflow', `item:${WORKSPACE_ID}:${DATAFLOW_ID}`, 'Synthetic dataflow'],
      ['datamart', `item:${WORKSPACE_ID}:${DATAMART_ID}`, 'Synthetic datamart'],
    ]);
  });

  it('links every item to its workspace', () => {
    const mapped = mapScanResult(scanResult(), WORKSPACE_ID);
    for (const asset of mapped?.assets.slice(1) ?? []) {
      expect(asset.parentSourceAssetId).toBe(`workspace:${WORKSPACE_ID}`);
      expect(asset.location).toBe('Synthetic workspace');
      expect(asset.fullyQualifiedName).toBe(
        `Synthetic workspace/${asset.displayName}`
      );
    }
  });

  it('reads descriptions and modification times where they exist', () => {
    const assets = mapScanResult(scanResult(), WORKSPACE_ID)?.assets ?? [];
    const byType = Object.fromEntries(
      assets.map((asset) => [asset.assetType, asset])
    );

    expect(byType.report.description).toBe('Report description');
    // A time without a zone is in UTC, not in local time.
    expect(byType.report.sourceModifiedAt?.toISOString()).toBe(
      '2030-02-03T04:05:06.780Z'
    );
    expect(byType.dataflow.sourceModifiedAt?.toISOString()).toBe(
      '2030-03-04T05:06:07.890Z'
    );
    expect(byType['semantic-model'].description).toBeNull();
    expect(byType['semantic-model'].sourceModifiedAt).toBeNull();
    // A value that is not a time is dropped, not stored as text.
    expect(byType.datamart.sourceModifiedAt).toBeNull();
    expect(byType.dashboard.description).toBeNull();
  });

  it('copies nothing that is not on the allowlist', () => {
    const mapped = mapScanResult(scanResult(), WORKSPACE_ID);
    const everything = JSON.stringify(mapped);

    expect(everything).not.toContain('SENSITIVE');
    expect(everything).not.toContain('example.invalid');
    expect(everything).not.toMatch(/expression|emailAddress|configuredBy/);
    for (const asset of mapped?.assets ?? []) {
      expect(Object.keys(asset).sort()).toEqual([
        'assetType',
        'description',
        'displayName',
        'fullyQualifiedName',
        'location',
        'parentSourceAssetId',
        'sourceAssetId',
        'sourceModifiedAt',
      ]);
    }
  });

  it('ignores the other workspaces of a result', () => {
    const everything = JSON.stringify(mapScanResult(scanResult(), WORKSPACE_ID));
    expect(everything).not.toContain(OTHER_WORKSPACE_ID);
    expect(everything).not.toContain('another workspace');
  });

  it('counts entries it cannot use instead of storing them', () => {
    // One report has no identifier and one repeats an identifier.
    expect(mapScanResult(scanResult(), WORKSPACE_ID)?.itemsSkipped).toBe(2);
  });

  it('reports a collection it does not store by name, count and field names', () => {
    expect(
      mapScanResult(scanResult(), WORKSPACE_ID)?.unsupportedCollections
    ).toEqual([
      {
        name: 'Lakehouse',
        count: 2,
        fields: [
          'createdBy',
          'description',
          'extendedProperties',
          'id',
          'lastUpdatedDate',
          'name',
          'state',
        ],
      },
    ]);
  });

  it('never reads the collections that hold people or labels', () => {
    const names = (
      mapScanResult(scanResult(), WORKSPACE_ID)?.unsupportedCollections ?? []
    ).map((collection) => collection.name);
    expect(names).not.toContain('users');
    expect(names).not.toContain('tags');
    expect(Object.keys(ITEM_COLLECTIONS)).not.toContain('users');
  });

  it('returns null when the result does not hold the workspace', () => {
    expect(
      mapScanResult(scanResult(), '99999999-9999-4999-8999-999999999999')
    ).toBeNull();
    expect(mapScanResult({ workspaces: [] }, WORKSPACE_ID)).toBeNull();
    expect(mapScanResult({}, WORKSPACE_ID)).toBeNull();
    expect(mapScanResult(null, WORKSPACE_ID)).toBeNull();
    expect(mapScanResult('text', WORKSPACE_ID)).toBeNull();
  });

  it('uses the identifier where the source gives no name', () => {
    const mapped = mapScanResult(
      { workspaces: [{ id: WORKSPACE_ID, reports: [{ id: REPORT_ID }] }] },
      WORKSPACE_ID
    );
    expect(mapped?.name).toBe(WORKSPACE_ID);
    expect(mapped?.assets[1].displayName).toBe(REPORT_ID);
  });

  it('shortens text to the length of its field and removes control characters', () => {
    const mapped = mapScanResult(
      {
        workspaces: [
          {
            id: WORKSPACE_ID,
            name: `  Work\u0000space\u0007  `,
            reports: [
              {
                id: REPORT_ID,
                name: 'n'.repeat(500),
                description: `${'d'.repeat(1999)}\u{1F600}tail`,
              },
            ],
          },
        ],
      },
      WORKSPACE_ID
    );

    expect(mapped?.name).toBe('Workspace');
    const report = mapped?.assets[1];
    expect(report?.displayName).toHaveLength(400);
    expect(report?.fullyQualifiedName.length).toBeLessThanOrEqual(2000);
    // The cut falls inside a surrogate pair, so the half is dropped.
    expect(report?.description).toBe('d'.repeat(1999));
  });

  it('accepts a workspace without any items', () => {
    const mapped = mapScanResult(
      { workspaces: [{ id: WORKSPACE_ID, name: 'Empty' }] },
      WORKSPACE_ID
    );
    expect(mapped?.assets).toHaveLength(1);
    expect(mapped?.itemsSkipped).toBe(0);
    expect(mapped?.unsupportedCollections).toEqual([]);
  });
});
