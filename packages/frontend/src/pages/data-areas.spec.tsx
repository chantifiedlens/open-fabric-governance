import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeDatabase } from '@/test/fake-data-api';

const { getRayfinClient } = vi.hoisted(() => ({ getRayfinClient: vi.fn() }));

vi.mock('@/lib/rayfin-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/rayfin-client')>()),
  getRayfinClient,
}));

import App from '@/App';

/**
 * These tests render the whole authenticated app at an area's location, so
 * they cover the route, the page, the loading hook and the data-access
 * services together. Only the Rayfin client is replaced, by an in-memory
 * fake that answers in the data API's wire format.
 */

const FIRST_SOURCE = '00000000-0000-4000-8000-00000000000a';
const SECOND_SOURCE = '00000000-0000-4000-8000-00000000000b';

let database: FakeDatabase;

function seedSources() {
  database.MetadataSource.rows.push(
    {
      id: FIRST_SOURCE,
      providerType: 'microsoft-fabric',
      displayName: 'Synthetic tenant',
      sourceIdentifier: '00000000-0000-0000-0000-000000000000',
      description: 'A synthetic source for tests',
      connectionStatus: 'connected',
      createdAt: '2030-01-10T08:00:00.000Z',
      updatedAt: '2030-01-12T09:30:00.000Z',
      lastSuccessfulDiscoveryAt: '2030-01-12T09:00:00.000Z',
    },
    {
      id: SECOND_SOURCE,
      providerType: 'future-platform',
      displayName: 'Unfamiliar source',
      sourceIdentifier: 'synthetic-host',
      description: null,
      connectionStatus: 'awaiting-approval',
      createdAt: '2030-01-11T08:00:00.000Z',
      updatedAt: '2030-01-11T08:00:00.000Z',
      lastSuccessfulDiscoveryAt: null,
    }
  );
}

function seedAssets() {
  database.CatalogAsset.rows.push(
    {
      id: '00000000-0000-4000-8000-0000000000a1',
      source_id: FIRST_SOURCE,
      sourceAssetId: 'synthetic-workspace',
      parentSourceAssetId: null,
      assetType: 'workspace',
      displayName: 'Synthetic workspace',
      fullyQualifiedName: 'Synthetic workspace',
      description: null,
      location: null,
      sourceModifiedAt: null,
      lastDiscoveredAt: '2030-01-12T09:00:00.000Z',
      isDeleted: 'false',
    },
    {
      id: '00000000-0000-4000-8000-0000000000a2',
      source_id: FIRST_SOURCE,
      sourceAssetId: 'synthetic-lakehouse',
      parentSourceAssetId: 'synthetic-workspace',
      assetType: 'lakehouse',
      displayName: 'Sales',
      fullyQualifiedName: 'Synthetic workspace/Sales',
      description: null,
      location: 'Synthetic workspace',
      sourceModifiedAt: null,
      lastDiscoveredAt: '2030-01-12T09:00:00.000Z',
      isDeleted: 'false',
    },
    {
      id: '00000000-0000-4000-8000-0000000000a3',
      source_id: FIRST_SOURCE,
      sourceAssetId: 'synthetic-old-lakehouse',
      parentSourceAssetId: 'synthetic-workspace',
      assetType: 'lakehouse',
      displayName: 'Retired',
      fullyQualifiedName: 'Synthetic workspace/Retired',
      description: null,
      location: null,
      sourceModifiedAt: null,
      lastDiscoveredAt: '2030-01-05T09:00:00.000Z',
      isDeleted: 'true',
    },
    {
      id: '00000000-0000-4000-8000-0000000000a4',
      source_id: SECOND_SOURCE,
      sourceAssetId: 'synthetic-model',
      parentSourceAssetId: null,
      assetType: 'semantic-model',
      displayName: 'Forecast',
      fullyQualifiedName: 'Forecast',
      description: null,
      location: 'Shared models',
      sourceModifiedAt: null,
      lastDiscoveredAt: '2030-01-11T09:00:00.000Z',
      isDeleted: false,
    }
  );
}

function seedScanRuns() {
  database.ScanRun.rows.push(
    {
      id: '00000000-0000-4000-8000-0000000000b1',
      source_id: FIRST_SOURCE,
      scanMode: 'full',
      status: 'succeeded',
      startedAt: '2030-01-12T08:55:00.000Z',
      completedAt: '2030-01-12T09:00:00.000Z',
      assetsDiscovered: 1234,
      assetsUpdated: 56,
      errorSummary: null,
      initiatedBy: 'synthetic-process',
    },
    {
      id: '00000000-0000-4000-8000-0000000000b2',
      source_id: SECOND_SOURCE,
      scanMode: 'incremental',
      status: 'failed',
      startedAt: '2030-01-13T08:55:00.000Z',
      completedAt: null,
      assetsDiscovered: 0,
      assetsUpdated: 0,
      errorSummary: 'The source did not answer.',
      initiatedBy: null,
    }
  );
}

function openArea(hash: string) {
  window.location.hash = hash;
  return render(<App />);
}

function main() {
  return screen.getByRole('main');
}

function rowOf(table: HTMLElement, name: string | RegExp) {
  const row = within(table).getByRole('rowheader', { name }).closest('tr');
  expect(row).not.toBeNull();
  return row as HTMLElement;
}

function tile(label: string) {
  const term = within(main()).getByText(label, { selector: 'dt' });
  return term.nextElementSibling?.textContent;
}

beforeEach(() => {
  database = new FakeDatabase();
  getRayfinClient.mockReset();
  getRayfinClient.mockResolvedValue({ data: database });
});

afterEach(() => {
  window.location.hash = '';
});

describe.each([
  {
    area: 'Connections',
    hash: '#/connections',
    entity: 'MetadataSource',
    loading: 'Loading sources',
    empty: 'No sources have been registered',
    error: 'The sources could not be loaded',
    controls: ['Refresh'],
    inputs: 0,
  },
  {
    area: 'Data Estate',
    hash: '#/data-estate',
    entity: 'CatalogAsset',
    loading: 'Loading assets',
    empty: 'The catalogue has no assets yet',
    error: 'The assets could not be loaded',
    controls: ['Refresh'],
    inputs: 0,
  },
  {
    area: 'Scans',
    hash: '#/scans',
    entity: 'ScanRun',
    loading: 'Loading scan history',
    empty: 'No scans have been recorded',
    error: 'The scan history could not be loaded',
    // Scans can start a scan. That is covered in `scans.scan.spec.tsx`.
    controls: ['Refresh', 'Scan workspace'],
    inputs: 1,
  },
])('$area: states of the list', ({ area, hash, entity, loading, empty, error, controls, inputs }) => {
  it('shows a loading state while the data service has not answered', () => {
    getRayfinClient.mockReturnValue(new Promise(() => {}));
    openArea(hash);

    expect(
      screen.getByRole('heading', { level: 1, name: area })
    ).toBeVisible();
    expect(within(main()).getByRole('status')).toHaveTextContent(loading);
    expect(within(main()).queryByRole('table')).toBeNull();
    expect(within(main()).queryByText(empty)).toBeNull();
    expect(within(main()).getByRole('button', { name: 'Loading…' })).toBeDisabled();
  });

  it('shows an empty state when the database holds no records', async () => {
    openArea(hash);

    expect(await within(main()).findByText(empty)).toBeVisible();
    expect(within(main()).queryByRole('table')).toBeNull();
    expect(within(main()).queryByRole('alert')).toBeNull();
    expect(within(main()).queryByRole('status')).toBeNull();
    // The empty state follows a real request to the data service.
    expect(database.operations(entity)).toContain('executePaginated');
  });

  it('shows an error, not an empty list, when the request fails', async () => {
    database.failure = new Error(
      'GraphQL errors: Invalid object name at https://example.invalid/graphql'
    );
    openArea(hash);

    const alert = await within(main()).findByRole('alert');
    expect(alert).toHaveTextContent(error);
    expect(alert).toHaveTextContent(
      'The data service could not complete the request. Try again.'
    );
    expect(alert).not.toHaveTextContent('example.invalid');
    expect(alert).not.toHaveTextContent('Invalid object name');
    expect(within(main()).queryByText(empty)).toBeNull();
    expect(within(main()).queryByRole('table')).toBeNull();
  });

  it('explains a session that the data service refuses', async () => {
    database.failure = Object.assign(new Error('rejected'), {
      name: 'NetworkError',
      status: 401,
    });
    openArea(hash);

    expect(await within(main()).findByRole('alert')).toHaveTextContent(
      'Reload the page and sign in again.'
    );
  });

  it('loads again when the user retries after an error', async () => {
    database.failure = new TypeError('Failed to fetch');
    openArea(hash);
    const alert = await within(main()).findByRole('alert');

    database.failure = null;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await within(main()).findByText(empty)).toBeVisible();
    expect(within(main()).queryByRole('alert')).toBeNull();
  });

  it('says which parts work and which are still planned', async () => {
    openArea(hash);
    await within(main()).findByText(empty);

    expect(
      within(main()).getByRole('heading', {
        name: 'What this area does today',
      })
    ).toBeVisible();
    expect(
      within(main()).getByRole('heading', { name: 'Works in this build' })
    ).toBeVisible();
    expect(
      within(main()).getByRole('heading', { name: 'Still planned' })
    ).toBeVisible();
    expect(within(main()).getByText('In progress')).toBeVisible();
    expect(
      within(main()).queryByText('This area is not available yet')
    ).toBeNull();
  });

  it('offers only its working controls, and changes nothing when opened', async () => {
    openArea(hash);
    await within(main()).findByText(empty);

    expect(
      within(main())
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(controls);
    expect(within(main()).queryAllByRole('textbox')).toHaveLength(inputs);
    for (const operation of database.operations()) {
      expect(['create', 'update', 'delete']).not.toContain(operation);
    }
  });
});

describe('Connections', () => {
  it('lists the stored sources with provider and connection status', async () => {
    seedSources();
    openArea('#/connections');

    const table = await within(main()).findByRole('table', {
      name: 'Sources',
    });
    expect(within(table).getAllByRole('row')).toHaveLength(3);

    const known = rowOf(table, /Synthetic tenant/);
    expect(known).toHaveTextContent('A synthetic source for tests');
    expect(known).toHaveTextContent('Microsoft Fabric');
    expect(known).toHaveTextContent('00000000-0000-0000-0000-000000000000');
    expect(known).toHaveTextContent('Connected');
    expect(
      within(known)
        .getAllByRole('time')
        .map((time) => time.getAttribute('datetime'))
    ).toEqual(['2030-01-12T09:00:00.000Z', '2030-01-12T09:30:00.000Z']);

    expect(within(main()).getByText('2 sources')).toBeVisible();
  });

  it('shows values it does not know in a readable form', async () => {
    seedSources();
    openArea('#/connections');
    const table = await within(main()).findByRole('table');

    const unfamiliar = rowOf(table, 'Unfamiliar source');
    expect(unfamiliar).toHaveTextContent('Future platform');
    expect(unfamiliar).toHaveTextContent('Awaiting approval');
    expect(unfamiliar).toHaveTextContent('Never');
    expect(unfamiliar).not.toHaveTextContent('null');
  });

  it('reads the database again on refresh and keeps the list meanwhile', async () => {
    seedSources();
    openArea('#/connections');
    const table = await within(main()).findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(3);

    database.MetadataSource.rows.pop();
    fireEvent.click(within(main()).getByRole('button', { name: 'Refresh' }));
    expect(within(main()).getByRole('table')).toBeVisible();

    await waitFor(() =>
      expect(
        within(within(main()).getByRole('table')).getAllByRole('row')
      ).toHaveLength(2)
    );
    expect(within(main()).getByText('1 source')).toBeVisible();
  });

  it('keeps the list and says so when a refresh fails', async () => {
    seedSources();
    openArea('#/connections');
    await within(main()).findByRole('table');

    database.failure = new TypeError('Failed to fetch');
    fireEvent.click(within(main()).getByRole('button', { name: 'Refresh' }));

    expect(await within(main()).findByRole('alert')).toHaveTextContent(
      'The list could not be refreshed, so it may be out of date.'
    );
    expect(
      within(within(main()).getByRole('table')).getAllByRole('row')
    ).toHaveLength(3);
  });
});

describe('Data Estate', () => {
  it('counts the stored assets', async () => {
    seedSources();
    seedAssets();
    openArea('#/data-estate');
    await within(main()).findByRole('table', { name: 'Assets' });

    expect(tile('Assets')).toBe('4');
    expect(tile('Asset types')).toBe('3');
    expect(tile('Sources with assets')).toBe('2');
    expect(tile('No longer present')).toBe('1');

    const byType = within(main()).getByRole('list', {
      name: 'Assets by type',
    });
    expect(
      within(byType)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Lakehouse2', 'Semantic model1', 'Workspace1']);
  });

  it('shows real zeros, and no table, for an empty catalogue', async () => {
    openArea('#/data-estate');
    await within(main()).findByText('The catalogue has no assets yet');

    expect(tile('Assets')).toBe('0');
    expect(tile('Asset types')).toBe('0');
    expect(tile('Sources with assets')).toBe('0');
    expect(tile('No longer present')).toBe('0');
    expect(within(main()).queryByRole('combobox')).toBeNull();
  });

  it('lists each asset with its type, source, hierarchy and state', async () => {
    seedSources();
    seedAssets();
    openArea('#/data-estate');
    const table = await within(main()).findByRole('table', { name: 'Assets' });

    const sales = rowOf(table, /^Sales/);
    expect(sales).toHaveTextContent('Synthetic workspace/Sales');
    expect(sales).toHaveTextContent('Lakehouse');
    expect(sales).toHaveTextContent('Synthetic tenant');
    expect(sales).toHaveTextContent('Present');
    expect(within(sales).getByRole('time')).toHaveAttribute(
      'datetime',
      '2030-01-12T09:00:00.000Z'
    );

    const retired = rowOf(table, /^Retired/);
    expect(retired).toHaveTextContent('No longer present');
    // No readable location was stored, so the parent identifier is shown.
    expect(retired).toHaveTextContent('Within synthetic-workspace');

    expect(rowOf(table, /^Synthetic workspace/)).toHaveTextContent('Top level');

    const forecast = rowOf(table, /^Forecast/);
    expect(forecast).toHaveTextContent('Semantic model');
    expect(forecast).toHaveTextContent('Unfamiliar source');
    expect(forecast).toHaveTextContent('Shared models');
  });

  it('narrows the list and the counts to one source', async () => {
    seedSources();
    seedAssets();
    openArea('#/data-estate');
    await within(main()).findByRole('table');

    const filter = within(main()).getByRole('combobox', { name: 'Source' });
    expect(
      within(filter)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['All sources', 'Synthetic tenant', 'Unfamiliar source']);

    fireEvent.change(filter, { target: { value: SECOND_SOURCE } });

    await waitFor(() => expect(tile('Assets')).toBe('1'));
    const table = within(main()).getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(rowOf(table, /^Forecast/)).toBeVisible();
    expect(
      within(main()).getByText(
        'The counts cover the assets of the selected source.'
      )
    ).toBeVisible();
    // The filter is applied by the data service, not in the browser.
    expect(database.requests.at(-1)).toMatchObject({
      entity: 'CatalogAsset',
      detail: { filter: { source_id: { eq: SECOND_SOURCE } } },
    });
  });

  it('says when the selected source has no assets', async () => {
    seedSources();
    database.MetadataSource.rows.pop();
    seedAssets();
    database.CatalogAsset.rows = database.CatalogAsset.rows.filter(
      (row) => row.source_id === SECOND_SOURCE
    );
    openArea('#/data-estate');
    await within(main()).findByRole('table');

    fireEvent.change(within(main()).getByRole('combobox', { name: 'Source' }), {
      target: { value: FIRST_SOURCE },
    });

    expect(
      await within(main()).findByText('No assets are stored for this source')
    ).toBeVisible();
    expect(tile('Assets')).toBe('0');
  });

  it('shows no counts when the assets could not be loaded', async () => {
    database.failure = new TypeError('Failed to fetch');
    openArea('#/data-estate');
    await within(main()).findByRole('alert');

    expect(within(main()).queryByText('Summary')).toBeNull();
    expect(within(main()).queryByText('Assets', { selector: 'dt' })).toBeNull();
  });
});

describe('Scans', () => {
  it('lists the scan history, most recent first', async () => {
    seedSources();
    seedScanRuns();
    openArea('#/scans');
    const table = await within(main()).findByRole('table', {
      name: 'Scan history',
    });

    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Unfamiliar source');
    expect(rows[1]).toHaveTextContent('Synthetic tenant');
    expect(within(main()).getByText('2 scans, most recent first')).toBeVisible();
  });

  it('shows status, mode, times and asset counts of a finished scan', async () => {
    seedSources();
    seedScanRuns();
    openArea('#/scans');
    const table = await within(main()).findByRole('table');

    const finished = rowOf(table, 'Synthetic tenant');
    expect(finished).toHaveTextContent('Succeeded');
    expect(finished).toHaveTextContent('Full');
    expect(finished).toHaveTextContent(
      new Intl.NumberFormat().format(1234)
    );
    expect(finished).toHaveTextContent('56');
    expect(finished).toHaveTextContent('synthetic-process');
    expect(
      within(finished)
        .getAllByRole('time')
        .map((time) => time.getAttribute('datetime'))
    ).toEqual(['2030-01-12T08:55:00.000Z', '2030-01-12T09:00:00.000Z']);
  });

  it('shows why a scan failed and that it did not complete', async () => {
    seedSources();
    seedScanRuns();
    openArea('#/scans');
    const table = await within(main()).findByRole('table');

    const failed = rowOf(table, 'Unfamiliar source');
    expect(failed).toHaveTextContent('Failed');
    expect(failed).toHaveTextContent('Incremental');
    expect(failed).toHaveTextContent('The source did not answer.');
    expect(failed).toHaveTextContent('Not completed');
    expect(failed).toHaveTextContent('Not recorded');
    expect(within(failed).getAllByRole('time')).toHaveLength(1);
  });
});

describe('layout on small screens', () => {
  it.each([
    ['#/connections', 'Sources', seedSources],
    [
      '#/data-estate',
      'Assets',
      () => {
        seedSources();
        seedAssets();
      },
    ],
    [
      '#/scans',
      'Scan history',
      () => {
        seedSources();
        seedScanRuns();
      },
    ],
  ])(
    'keeps the table of %s inside a container that scrolls and takes focus',
    async (hash, name, seed) => {
      seed();
      openArea(hash);
      const table = await within(main()).findByRole('table', { name });

      const scroller = within(main()).getByRole('group', { name });
      expect(scroller).toContainElement(table);
      expect(scroller).toHaveClass('overflow-x-auto');
      expect(scroller).toHaveAttribute('tabindex', '0');
      act(() => scroller.focus());
      expect(scroller).toHaveFocus();
    }
  );

  it('stacks the summary in two columns before it widens to four', async () => {
    openArea('#/data-estate');
    await within(main()).findByText('The catalogue has no assets yet');

    const tiles = within(main())
      .getByText('Assets', { selector: 'dt' })
      .closest('dl');
    expect(tiles).toHaveClass('grid-cols-2', 'lg:grid-cols-4');
  });
});