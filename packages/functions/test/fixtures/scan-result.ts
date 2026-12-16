/**
 * A synthetic scan result in the shape that Microsoft documents for
 * `GET admin/workspaces/scanResult/{scanId}`.
 *
 * Every value is made up. It deliberately contains what a real result can
 * contain and what the catalogue must never store: e-mail addresses, access
 * lists, expressions and connection details. The tests check that none of it
 * gets through. The marker `SENSITIVE` is in each such value.
 */

export const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_WORKSPACE_ID = '22222222-2222-4222-8222-222222222222';

export const REPORT_ID = 'aaaaaaa1-0000-4000-8000-000000000001';
export const DASHBOARD_ID = 'aaaaaaa2-0000-4000-8000-000000000002';
export const DATASET_ID = 'aaaaaaa3-0000-4000-8000-000000000003';
export const DATAFLOW_ID = 'aaaaaaa4-0000-4000-8000-000000000004';
export const DATAMART_ID = 'aaaaaaa5-0000-4000-8000-000000000005';

const USERS = [
  {
    displayName: 'SENSITIVE Synthetic Person',
    emailAddress: 'SENSITIVE.person@example.invalid',
    identifier: 'SENSITIVE.person@example.invalid',
    graphId: '99999999-9999-4999-8999-999999999999',
    principalType: 'User',
  },
];

export function scanResult(): unknown {
  return {
    workspaces: [
      {
        id: OTHER_WORKSPACE_ID,
        name: 'Another synthetic workspace',
        type: 'Workspace',
        state: 'Active',
        reports: [
          {
            id: 'bbbbbbb1-0000-4000-8000-000000000001',
            name: 'Report of another workspace',
          },
        ],
      },
      {
        // Upper case on purpose: identifiers are compared without case.
        id: WORKSPACE_ID.toUpperCase(),
        name: 'Synthetic workspace',
        description: 'A workspace that exists only in this test.',
        type: 'Workspace',
        state: 'Active',
        isOnDedicatedCapacity: true,
        capacityId: '33333333-3333-4333-8333-333333333333',
        reports: [
          {
            id: REPORT_ID,
            name: 'Synthetic report',
            description: 'Report description',
            datasetId: DATASET_ID,
            createdDateTime: '2030-01-02T03:04:05.67',
            modifiedDateTime: '2030-02-03T04:05:06.78',
            modifiedBy: 'SENSITIVE.editor@example.invalid',
            createdBy: 'SENSITIVE.author@example.invalid',
            reportType: 'PowerBIReport',
            endorsementDetails: {
              endorsement: 'Certified',
              certifiedBy: 'SENSITIVE.certifier@example.invalid',
            },
            sensitivityLabel: {
              labelId: '44444444-4444-4444-8444-444444444444',
            },
            users: USERS,
          },
          // No usable identifier: skipped.
          { name: 'Report without an identifier' },
          // The same identifier twice: the second is skipped.
          { id: REPORT_ID, name: 'Duplicate of the synthetic report' },
        ],
        dashboards: [
          {
            id: DASHBOARD_ID,
            displayName: 'Synthetic dashboard',
            isReadOnly: false,
            tiles: [{ id: 'tile', title: 'SENSITIVE tile title' }],
            users: USERS,
          },
        ],
        datasets: [
          {
            id: DATASET_ID,
            name: 'Synthetic model',
            description: null,
            configuredBy: 'SENSITIVE.owner@example.invalid',
            targetStorageMode: 'Abf',
            tables: [
              {
                name: 'SENSITIVE_table',
                columns: [{ name: 'SENSITIVE_column', dataType: 'Int64' }],
                measures: [
                  {
                    name: 'SENSITIVE_measure',
                    expression: 'SENSITIVE CALCULATE(SUM(x))',
                  },
                ],
                source: [{ expression: 'SENSITIVE let Source = 1 in Source' }],
              },
            ],
            expressions: [
              { name: 'SENSITIVE_query', expression: 'SENSITIVE Sql.Database' },
            ],
            roles: [
              {
                name: 'SENSITIVE_role',
                members: [{ memberName: 'SENSITIVE.member@example.invalid' }],
              },
            ],
            users: USERS,
          },
        ],
        dataflows: [
          {
            objectId: DATAFLOW_ID,
            name: 'Synthetic dataflow',
            description: 'Dataflow description',
            configuredBy: 'SENSITIVE.owner@example.invalid',
            modifiedBy: 'SENSITIVE.editor@example.invalid',
            modifiedDateTime: '2030-03-04T05:06:07.890Z',
            modelUrl: 'https://SENSITIVE.example.invalid/model.json',
            users: USERS,
          },
        ],
        datamarts: [
          {
            id: DATAMART_ID,
            name: 'Synthetic datamart',
            description: 'Datamart description',
            type: 'Sql',
            configuredBy: 'SENSITIVE.owner@example.invalid',
            modifiedDateTime: 'not a date',
            Users: USERS,
          },
        ],
        // A collection that this version does not store.
        Lakehouse: [
          {
            id: 'ccccccc1-0000-4000-8000-000000000001',
            name: 'SENSITIVE lakehouse name',
            description: 'SENSITIVE lakehouse description',
            state: 'Active',
            lastUpdatedDate: '2030-01-01T00:00:00',
            createdBy: 'SENSITIVE.author@example.invalid',
          },
          {
            id: 'ccccccc2-0000-4000-8000-000000000002',
            name: 'SENSITIVE second lakehouse',
            extendedProperties: { DwProperties: 'SENSITIVE' },
          },
        ],
        emptyCollection: [],
        users: USERS,
        tags: [{ id: '55555555-5555-4555-8555-555555555555' }],
      },
    ],
    datasourceInstances: [
      {
        datasourceType: 'Sql',
        connectionDetails: {
          server: 'SENSITIVE.server.example.invalid',
          database: 'SENSITIVE_database',
        },
        datasourceId: '66666666-6666-4666-8666-666666666666',
      },
    ],
  };
}

/** The number of assets the result above yields: the workspace and 5 items. */
export const EXPECTED_ASSETS = 6;
