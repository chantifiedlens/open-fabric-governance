/**
 * Checks the registered data schema against the rules of this project.
 *
 * The test analyses the built entities with the analyser that the Rayfin CLI
 * uses to generate the data API configuration, so it sees what a deployment
 * would see. It contacts nothing: no Fabric, no database.
 *
 * The analyser is imported from an internal entry point of
 * `@microsoft/rayfin-core`. That is acceptable here because every Rayfin
 * package in this repository is pinned to one version; revisit this import
 * when that version changes.
 *
 * Named `*.spec.mjs` on purpose: `scripts/run-template-tests.mjs` collects
 * every `*.test.mjs` file in the repository.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ConfigGenerator,
  SchemaAnalyzer,
} from '@microsoft/rayfin-core/_internal/analysis';

import * as dataPackage from '../dist/index.js';

const EXPECTED_ENTITIES = ['MetadataSource', 'CatalogAsset', 'ScanRun'];

/** Field names that would suggest a credential is being stored. */
const CREDENTIAL_LIKE =
  /password|passwd|secret|token|credential|connectionstring|apikey|accesskey/i;

const analysed = new SchemaAnalyzer(dataPackage.schema, 'mssql', {
  log: () => {},
}).analyzeEntities();
const config = new ConfigGenerator('mssql').generateConfig(analysed);

function entity(name) {
  const match = analysed.find((candidate) => candidate.name === name);
  assert.ok(match, `${name} is not in the analysed schema`);
  return match;
}

function field(entityName, fieldName) {
  const match = entity(entityName).fields.find(
    (candidate) => candidate.name === fieldName
  );
  assert.ok(match, `${entityName}.${fieldName} does not exist`);
  return match;
}

describe('schema registration', () => {
  it('registers exactly the three initial entities', () => {
    assert.deepEqual(
      dataPackage.schema.map((entityClass) => entityClass.name),
      EXPECTED_ENTITIES
    );
    assert.deepEqual(
      analysed.map((candidate) => candidate.name),
      EXPECTED_ENTITIES
    );
    assert.deepEqual(Object.keys(config.entities), EXPECTED_ENTITIES);
  });

  it('exports every registered entity class', () => {
    for (const entityClass of dataPackage.schema) {
      assert.equal(dataPackage[entityClass.name], entityClass);
    }
  });

  it('gives every entity a uuid primary key named id', () => {
    for (const candidate of analysed) {
      const keys = candidate.fields.filter((item) => item.primaryKey);
      assert.deepEqual(
        keys.map((item) => [item.name, item.dbType]),
        [['id', 'UNIQUEIDENTIFIER']],
        candidate.name
      );
    }
  });
});

describe('permissions', () => {
  it('declares an explicit permission on every entity', () => {
    // An entity without a permission decorator has no entry here, and the
    // generator then falls back to an implicit default. That default must
    // never be what protects a table.
    for (const candidate of analysed) {
      assert.deepEqual(
        candidate.permissions,
        { authenticated: ['read'] },
        `${candidate.name} must declare its own permission`
      );
    }
  });

  it('grants read access to signed-in users only, with no catalogue writes', () => {
    for (const name of EXPECTED_ENTITIES) {
      assert.deepEqual(
        config.entities[name].permissions,
        [{ role: 'authenticated', actions: ['read'] }],
        name
      );
    }
  });
});

describe('fields', () => {
  it('bounds every text field', () => {
    for (const candidate of analysed) {
      const textFields = candidate.fields.filter(
        (item) => item.originalFieldMetadata?.format === 'text'
      );
      assert.ok(textFields.length > 0, candidate.name);
      for (const item of textFields) {
        const label = `${candidate.name}.${item.name}`;
        assert.match(item.dbType, /^NVARCHAR\(\d+\)$/, label);
        const max = item.originalFieldMetadata.max;
        assert.ok(Number.isInteger(max) && max > 0 && max <= 4000, label);
      }
    }
  });

  it('keeps the text limits that the app checks input against', () => {
    // `packages/frontend/src/data/field-limits.ts` holds the same figures,
    // and `packages/functions/src/fabric-scanner/field-limits.ts` those that
    // the scanner writes. Change them together.
    const limits = Object.fromEntries(
      analysed.map((candidate) => [
        candidate.name,
        Object.fromEntries(
          candidate.fields
            .filter((item) => item.originalFieldMetadata?.format === 'text')
            .map((item) => [item.name, item.originalFieldMetadata.max])
        ),
      ])
    );
    assert.deepEqual(limits, {
      MetadataSource: {
        providerType: 64,
        displayName: 200,
        sourceIdentifier: 400,
        description: 2000,
        connectionStatus: 32,
      },
      CatalogAsset: {
        sourceAssetId: 450,
        parentSourceAssetId: 450,
        assetType: 64,
        displayName: 400,
        fullyQualifiedName: 2000,
        description: 2000,
        location: 2000,
      },
      ScanRun: {
        scanMode: 32,
        status: 32,
        errorSummary: 2000,
        initiatedBy: 200,
        providerScanId: 64,
        providerStatus: 32,
      },
    });
  });

  it('creates no unbounded column of any kind', () => {
    for (const candidate of analysed) {
      for (const item of candidate.fields) {
        assert.doesNotMatch(
          item.dbType,
          /MAX|\bTEXT\b/i,
          `${candidate.name}.${item.name}`
        );
      }
    }
  });

  it('has no field that is named like a credential', () => {
    for (const candidate of analysed) {
      for (const item of candidate.fields) {
        assert.doesNotMatch(
          item.name,
          CREDENTIAL_LIKE,
          `${candidate.name}.${item.name}`
        );
      }
    }
  });

  it('makes exactly the documented fields optional', () => {
    const optional = Object.fromEntries(
      analysed.map((candidate) => [
        candidate.name,
        candidate.fields
          .filter((item) => item.nullable && !item.isRelationship)
          .map((item) => item.name),
      ])
    );
    assert.deepEqual(optional, {
      MetadataSource: ['description', 'lastSuccessfulDiscoveryAt'],
      CatalogAsset: [
        'parentSourceAssetId',
        'description',
        'location',
        'sourceModifiedAt',
      ],
      ScanRun: [
        'completedAt',
        'errorSummary',
        'initiatedBy',
        'providerScanId',
        'providerStatus',
      ],
    });
  });

  it('does not accept a negative asset count', () => {
    for (const name of ['assetsDiscovered', 'assetsUpdated']) {
      const item = field('ScanRun', name);
      assert.equal(item.dbType, 'INT');
      assert.equal(item.nullable, false);
      assert.match(item.checkConstraint, />= 0/);
    }
  });
});

describe('relationships', () => {
  for (const child of ['CatalogAsset', 'ScanRun']) {
    it(`links ${child} to its source through a required uuid foreign key`, () => {
      const foreignKey = field(child, 'source_id');
      assert.equal(foreignKey.dbType, 'UNIQUEIDENTIFIER');
      assert.equal(foreignKey.nullable, false);

      const relationship = field(child, 'source');
      assert.equal(relationship.relationshipType, 'many-to-one');
      assert.equal(relationship.generatedForeignKeyColumn, 'source_id');
      assert.deepEqual(relationship.foreignKey, {
        referencedEntity: 'MetadataSource',
        referencedField: 'id',
      });

      const generated = config.entities[child];
      assert.deepEqual(generated.relationships.source, {
        cardinality: 'one',
        'target.entity': 'MetadataSource',
        'source.fields': ['source_id'],
        'target.fields': ['id'],
      });
      assert.deepEqual(
        generated['x-schema'].constraints.foreignKeys.map((key) => ({
          columns: key.columns,
          referencedTable: key.referencedTable,
          referencedColumns: key.referencedColumns,
        })),
        [
          {
            columns: ['source_id'],
            referencedTable: 'MetadataSources',
            referencedColumns: ['id'],
          },
        ]
      );
    });
  }

  it('lets a source reach its assets and its scan runs', () => {
    const relationships = config.entities.MetadataSource.relationships;
    assert.equal(relationships.assets.cardinality, 'many');
    assert.equal(relationships.assets['target.entity'], 'CatalogAsset');
    assert.equal(relationships.scanRuns.cardinality, 'many');
    assert.equal(relationships.scanRuns['target.entity'], 'ScanRun');
  });

  it('records the asset hierarchy as a source identifier, not a foreign key', () => {
    const parent = field('CatalogAsset', 'parentSourceAssetId');
    assert.equal(parent.isRelationship, false);
    assert.equal(parent.dbType, 'NVARCHAR(450)');
    assert.equal(parent.nullable, true);
  });
});
