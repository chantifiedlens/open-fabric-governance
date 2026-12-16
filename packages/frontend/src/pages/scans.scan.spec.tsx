import {
  act,
  fireEvent,
  render,
  screen,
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
import { MAX_CHECKS, POLL_INTERVAL_MS } from '@/app/workspace-scan.controller';
import { parseWorkspaceId } from '@/data';

/**
 * The workspace scan as a person sees it in the Scans area. The whole
 * authenticated app is rendered; only the Rayfin client is replaced. The
 * three server-side functions answer from a script, and the data service is
 * the in-memory fake. Time is under the control of the test, so that the
 * interval between two questions about a scan can be checked.
 */

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const SOURCE_ID = '00000000-0000-4000-8000-00000000000a';
const RUN_ID = '00000000-0000-4000-8000-0000000000c1';

const started = {
  ok: true,
  scanRunId: RUN_ID,
  sourceId: SOURCE_ID,
  status: 'running',
  providerStatus: 'NotStarted',
};

const progress = (providerStatus: string, resultsReady = false) => ({
  ok: true,
  scanRunId: RUN_ID,
  status: 'running',
  providerStatus,
  resultsReady,
  assetsDiscovered: 0,
  assetsUpdated: 0,
  errorSummary: null,
});

const summary = (overrides: object = {}) => ({
  ok: true,
  scanRunId: RUN_ID,
  complete: true,
  status: 'succeeded',
  workspaceName: 'Synthetic workspace',
  assetsDiscovered: 6,
  assetsProcessed: 6,
  assetsCreated: 4,
  assetsUpdated: 2,
  itemsSkipped: 0,
  unsupportedCollections: [],
  ...overrides,
});

const failure = (code: string, message: string, overrides: object = {}) => ({
  ok: false,
  code,
  message,
  scanRunId: RUN_ID,
  runStatus: 'running',
  retryAfterSeconds: null,
  identityKind: null,
  ...overrides,
});

let database: FakeDatabase;
let functions: {
  startWorkspaceScan: { invoke: ReturnType<typeof vi.fn> };
  checkWorkspaceScan: { invoke: ReturnType<typeof vi.fn> };
  retrieveWorkspaceScan: { invoke: ReturnType<typeof vi.fn> };
};

function panel() {
  return screen.getByRole('region', { name: 'Scan a workspace' });
}

function input() {
  return within(panel()).getByRole('textbox', { name: 'Workspace ID' });
}

function scanButton() {
  return within(panel()).getByRole('button', { name: 'Scan workspace' });
}

async function openScans() {
  window.location.hash = '#/scans';
  const view = render(<App />);
  await screen.findByRole('heading', { level: 2, name: 'Scan history' });
  await screen.findByText(/No scans have been recorded|most recent first/);
  return view;
}

function submit(value: string) {
  fireEvent.change(input(), { target: { value } });
  fireEvent.click(scanButton());
}

/** Lets the given time pass. */
async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

function historyReads() {
  return database.requests.filter(
    (request) =>
      request.entity === 'ScanRun' && request.operation === 'executePaginated'
  ).length;
}

beforeEach(() => {
  // The clock advances with real time too, so that the test tooling keeps
  // working, and jumps when a test lets time pass.
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    toFake: ['setTimeout', 'clearTimeout'],
  });
  database = new FakeDatabase();
  functions = {
    startWorkspaceScan: { invoke: vi.fn() },
    checkWorkspaceScan: { invoke: vi.fn() },
    retrieveWorkspaceScan: { invoke: vi.fn() },
  };
  getRayfinClient.mockReset();
  getRayfinClient.mockResolvedValue({ data: database, functions });
});

afterEach(() => {
  vi.useRealTimers();
  window.location.hash = '';
});

describe('workspace ID', () => {
  it('is read from an ID or from the address of a workspace', () => {
    expect(parseWorkspaceId(`  ${WORKSPACE_ID.toUpperCase()} `)).toBe(
      WORKSPACE_ID
    );
    expect(
      parseWorkspaceId(
        `https://app.fabric.microsoft.com/groups/${WORKSPACE_ID}/list?experience=fabric-developer`
      )
    ).toBe(WORKSPACE_ID);
    expect(
      parseWorkspaceId(`https://app.fabric.microsoft.com/groups/${WORKSPACE_ID}`)
    ).toBe(WORKSPACE_ID);
  });

  it.each([
    '',
    'my workspace',
    '11111111-1111-4111-8111-11111111111',
    `${WORKSPACE_ID}0`,
    'https://app.fabric.microsoft.com/groups/me/list',
    `https://app.fabric.microsoft.com/items/${WORKSPACE_ID}`,
  ])('is not found in %j', (value) => {
    expect(parseWorkspaceId(value)).toBeNull();
  });
});

describe('Scans: scanning a workspace', () => {
  it('offers the scan with a labelled input and says where the ID is found', async () => {
    await openScans();

    expect(input()).toHaveValue('');
    expect(input()).toHaveAccessibleDescription(/follows \/groups\/ in the/);
    expect(scanButton()).toBeEnabled();
    expect(panel()).toHaveTextContent(
      'no data, no expressions and no user details'
    );
    expect(panel()).toHaveTextContent(
      'The app item must run under its own identity in Microsoft Fabric'
    );
    // Opening the page starts nothing.
    expect(functions.startWorkspaceScan.invoke).not.toHaveBeenCalled();
    expect(within(panel()).queryByRole('status')).toBeNull();
  });

  it.each([
    ['', 'Enter the ID of the workspace to scan.'],
    ['not an id', 'This is not a workspace ID.'],
  ])('refuses %j without starting a scan', async (value, message) => {
    await openScans();
    submit(value);

    expect(within(panel()).getByRole('alert')).toHaveTextContent(message);
    expect(input()).toBeInvalid();
    expect(input()).toHaveAccessibleDescription(new RegExp(message));
    expect(functions.startWorkspaceScan.invoke).not.toHaveBeenCalled();

    // The message goes away once the value is changed.
    fireEvent.change(input(), { target: { value: 'x' } });
    expect(within(panel()).queryByRole('alert')).toBeNull();
  });

  it('starts a scan of the workspace named by a pasted address', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    await openScans();

    submit(`https://app.fabric.microsoft.com/groups/${WORKSPACE_ID}/list`);

    expect(
      await within(panel()).findByText('Scan submitted')
    ).toBeVisible();
    expect(functions.startWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    expect(functions.startWorkspaceScan.invoke.mock.calls[0][0]).toEqual({
      workspaceId: WORKSPACE_ID,
    });
  });

  it('follows a scan from submission to its stored result', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke
      .mockResolvedValueOnce(progress('Running'))
      .mockResolvedValueOnce(progress('Succeeded', true));
    functions.retrieveWorkspaceScan.invoke.mockResolvedValue(summary());
    await openScans();
    const readsBefore = historyReads();

    submit(WORKSPACE_ID);

    // Submitted: the person is told, and the form waits for the scan.
    await within(panel()).findByText('Scan submitted');
    const status = within(panel()).getByRole('status');
    expect(status).toHaveTextContent('waiting to start');
    expect(status).toHaveTextContent('Progress is checked every 30 seconds');
    expect(scanButton()).toBeDisabled();
    expect(input()).toBeDisabled();
    // The history was read again, because a scan run now exists.
    await advance(0);
    expect(historyReads()).toBeGreaterThan(readsBefore);
    expect(functions.checkWorkspaceScan.invoke).not.toHaveBeenCalled();

    // Running.
    await advance(POLL_INTERVAL_MS);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    expect(functions.checkWorkspaceScan.invoke.mock.calls[0][0]).toEqual({
      scanRunId: RUN_ID,
    });
    expect(within(panel()).getByRole('status')).toHaveTextContent(
      'the scan is running'
    );
    expect(functions.retrieveWorkspaceScan.invoke).not.toHaveBeenCalled();

    // Finished: the result is stored without another action.
    await advance(POLL_INTERVAL_MS);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(2);
    expect(functions.retrieveWorkspaceScan.invoke).toHaveBeenCalledTimes(1);

    const done = within(panel()).getByRole('status');
    expect(done).toHaveTextContent('Scan completed');
    expect(done).toHaveTextContent(
      'Synthetic workspace: 6 assets discovered, 4 new and 2 updated.'
    );
    expect(
      within(done).getByRole('link', { name: 'Data Estate' })
    ).toHaveAttribute('href', '#/data-estate');
    expect(
      within(done).getByRole('link', { name: 'Connections' })
    ).toHaveAttribute('href', '#/connections');
    expect(scanButton()).toBeEnabled();
    expect(within(panel()).queryByRole('alert')).toBeNull();

    // Nothing more is asked once the scan has ended.
    await advance(POLL_INTERVAL_MS * 3);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(2);

    fireEvent.click(within(done).getByRole('button', { name: 'Close' }));
    expect(within(panel()).queryByRole('status')).toBeNull();
  });

  it('does not ask about a scan more often than every 30 seconds', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue(progress('Running'));
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    expect(POLL_INTERVAL_MS).toBe(30_000);
    await advance(25_000);
    expect(functions.checkWorkspaceScan.invoke).not.toHaveBeenCalled();
    await advance(5_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    await advance(25_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    await advance(5_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(2);
  });

  it('checks at once when asked, and then waits a full interval again', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue(progress('Running'));
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    await advance(10_000);
    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Check progress now' })
    );
    await advance(0);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);

    // The check that was due at 30 seconds was replaced, not added to.
    await advance(25_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    await advance(5_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(2);
  });

  it('shows while a check is running, and does not start a second one', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockReturnValue(new Promise(() => {}));
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    fireEvent.click(
      within(panel()).getByRole('button', { name: 'Check progress now' })
    );
    await advance(0);

    expect(
      within(panel()).getByRole('button', { name: 'Checking…' })
    ).toBeDisabled();
    await advance(POLL_INTERVAL_MS * 2);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
  });

  it('stores a large result in several calls and shows how far it is', async () => {
    let finish!: (value: unknown) => void;
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue(
      progress('Succeeded', true)
    );
    functions.retrieveWorkspaceScan.invoke
      .mockResolvedValueOnce(
        summary({
          complete: false,
          status: 'running',
          assetsDiscovered: 900,
          assetsProcessed: 400,
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        })
      );
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    await advance(POLL_INTERVAL_MS);

    const storing = within(panel()).getByRole('status');
    expect(storing).toHaveTextContent('Storing the results…');
    expect(storing).toHaveTextContent('400 of 900 assets stored so far.');
    expect(functions.retrieveWorkspaceScan.invoke).toHaveBeenCalledTimes(2);
    expect(scanButton()).toBeDisabled();

    await act(async () => finish(summary({ assetsDiscovered: 900 })));
    expect(within(panel()).getByRole('status')).toHaveTextContent(
      'Scan completed'
    );
  });

  it('names the item types of the workspace that are not stored yet', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue(
      progress('Succeeded', true)
    );
    functions.retrieveWorkspaceScan.invoke.mockResolvedValue(
      summary({
        assetsDiscovered: 1,
        assetsCreated: 1,
        assetsUpdated: 0,
        itemsSkipped: 1,
        unsupportedCollections: [
          { name: 'Lakehouse', count: 2, fields: ['id', 'name'] },
          { name: 'warehouses', count: 1, fields: ['id', 'name'] },
        ],
      })
    );
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');
    await advance(POLL_INTERVAL_MS);

    const done = within(panel()).getByRole('status');
    expect(done).toHaveTextContent(
      'Synthetic workspace: 1 asset discovered, 1 new and 0 updated.'
    );
    expect(done).toHaveTextContent('1 entry of the scan result');
    expect(
      within(
        within(done).getByRole('list', {
          name: 'Item types that are not stored yet',
        })
      )
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['Lakehouse (2)', 'warehouses (1)']);
  });

  it('says what is missing when the app identity may not use the Admin APIs', async () => {
    const message =
      'The Power BI Admin API refused the request. The app calls it as the owner of the app item in Fabric, and that account must be a Fabric administrator.';
    functions.startWorkspaceScan.invoke.mockResolvedValue(
      failure('NOT_AUTHORISED', message, {
        runStatus: 'failed',
        identityKind: 'user',
      })
    );
    await openScans();
    const readsBefore = historyReads();

    submit(WORKSPACE_ID);

    const alert = await within(panel()).findByRole('alert');
    expect(alert).toHaveTextContent('The scan did not complete');
    expect(alert).toHaveTextContent(message);
    // The failed run is in the history, so the history was read again.
    await advance(0);
    expect(historyReads()).toBeGreaterThan(readsBefore);
    // Nothing is asked about a scan that never started.
    await advance(POLL_INTERVAL_MS * 2);
    expect(functions.checkWorkspaceScan.invoke).not.toHaveBeenCalled();
    // The form can be used again.
    expect(scanButton()).toBeEnabled();
    expect(input()).toHaveValue(WORKSPACE_ID);

    fireEvent.click(within(alert).getByRole('button', { name: 'Close' }));
    expect(within(panel()).queryByRole('alert')).toBeNull();
  });

  it('reports a scan that the scanning service could not complete', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue({
      ...progress('Failed'),
      status: 'failed',
      errorSummary: 'The scanning service reported that the scan failed.',
    });
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    await advance(POLL_INTERVAL_MS);

    expect(within(panel()).getByRole('alert')).toHaveTextContent(
      'The scanning service reported that the scan failed.'
    );
    expect(functions.retrieveWorkspaceScan.invoke).not.toHaveBeenCalled();
    await advance(POLL_INTERVAL_MS * 2);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
  });

  it('waits as long as the scanning service asks when it is throttled', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke
      .mockResolvedValueOnce(
        failure(
          'THROTTLED',
          'The scanning service is limiting requests at the moment. Try again later.',
          { retryAfterSeconds: 90 }
        )
      )
      .mockResolvedValue(progress('Running'));
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');
    await advance(POLL_INTERVAL_MS);

    const status = within(panel()).getByRole('status');
    expect(status).toHaveTextContent('Scan submitted');
    expect(status).toHaveTextContent('limiting requests at the moment');
    expect(within(panel()).queryByRole('alert')).toBeNull();

    await advance(80_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    await advance(10_000);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(2);
    expect(within(panel()).getByRole('status')).not.toHaveTextContent(
      'limiting requests'
    );
  });

  it('stops asking after three failed attempts in a row and leaves the scan open', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockRejectedValue(
      new TypeError('Failed to fetch https://example.invalid/functions')
    );
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    await advance(POLL_INTERVAL_MS);
    expect(within(panel()).getByRole('status')).toHaveTextContent(
      'The server-side function could not be reached.'
    );
    await advance(POLL_INTERVAL_MS);
    await advance(POLL_INTERVAL_MS);

    const alert = within(panel()).getByRole('alert');
    expect(alert).toHaveTextContent(
      'The scan is still open: check its progress later from the scan history.'
    );
    expect(alert).not.toHaveTextContent('example.invalid');
    await advance(POLL_INTERVAL_MS * 3);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(3);
  });

  it('stops asking about a scan that does not finish', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue(progress('Running'));
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    for (let check = 0; check < MAX_CHECKS + 5; check += 1) {
      await advance(POLL_INTERVAL_MS);
    }

    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(
      MAX_CHECKS
    );
    expect(within(panel()).getByRole('alert')).toHaveTextContent(
      'The scan has not finished after a long wait. It is still open'
    );
  });

  it('shows a safe message when the function cannot be called at all', async () => {
    functions.startWorkspaceScan.invoke.mockRejectedValue(
      Object.assign(
        new Error('Function invocation failed: stack at https://example.invalid'),
        { name: 'FunctionsError' }
      )
    );
    await openScans();
    submit(WORKSPACE_ID);

    const alert = await within(panel()).findByRole('alert');
    expect(alert).toHaveTextContent(
      'Could not start the scan. The server-side function could not complete the request. Try again.'
    );
    expect(alert).not.toHaveTextContent('example.invalid');
    expect(scanButton()).toBeEnabled();
  });

  it('says so when Fabric does not give the app a token for the Admin API', async () => {
    // What the deployed backend answers while the app item runs as its owner.
    const refusal = Object.assign(
      new Error(
        'WorkloadException/GenericConnectionCustomAudienceRequiresItemIdentity: Connections to a custom audience are only available when the item uses its own identity.'
      ),
      {
        name: 'NetworkError',
        status: 400,
        workload: {
          errorCode: 'WorkloadException',
          subErrorCode: 'GenericConnectionCustomAudienceRequiresItemIdentity',
        },
      }
    );
    functions.startWorkspaceScan.invoke.mockRejectedValue(refusal);
    await openScans();

    submit(WORKSPACE_ID);

    const alert = await within(panel()).findByRole('alert');
    expect(alert).toHaveTextContent(
      'Could not start the scan. Microsoft Fabric did not let the app call the Power BI Admin API.'
    );
    expect(alert).toHaveTextContent(
      'only when the app item runs under its own identity, and this app item runs as its owner'
    );
    expect(alert).not.toHaveTextContent('could not be reached');
    expect(alert).not.toHaveTextContent('WorkloadException');
    expect(scanButton()).toBeEnabled();
  });

  it('stops following a scan at once when Fabric refuses the app a token', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockRejectedValue(
      Object.assign(new Error('WorkloadException'), {
        name: 'NetworkError',
        status: 400,
        workload: {
          subErrorCode: 'GenericConnectionCustomAudienceRequiresItemIdentity',
        },
      })
    );
    await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    await advance(POLL_INTERVAL_MS);

    expect(within(panel()).getByRole('alert')).toHaveTextContent(
      'this app item runs as its owner'
    );
    // Waiting would not change the answer, so nothing more is asked.
    await advance(POLL_INTERVAL_MS * 3);
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
  });

  it('follows the scan that is already running for the workspace', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(
      failure('SCAN_IN_PROGRESS', 'A scan of this workspace is already running.')
    );
    functions.checkWorkspaceScan.invoke.mockResolvedValue(progress('Running'));
    await openScans();

    submit(WORKSPACE_ID);

    await within(panel()).findByText('Scan submitted');
    await advance(0);
    expect(within(panel()).getByRole('status')).toHaveTextContent(
      'A scan of this workspace was already running. Its progress is shown here.'
    );
    // It is asked about at once: nobody knows how long it has been running.
    expect(functions.checkWorkspaceScan.invoke).toHaveBeenCalledTimes(1);
    expect(functions.checkWorkspaceScan.invoke.mock.calls[0][0]).toEqual({
      scanRunId: RUN_ID,
    });
    expect(within(panel()).queryByRole('alert')).toBeNull();
  });

  it('stops asking when the person leaves the page', async () => {
    functions.startWorkspaceScan.invoke.mockResolvedValue(started);
    functions.checkWorkspaceScan.invoke.mockResolvedValue(progress('Running'));
    const view = await openScans();
    submit(WORKSPACE_ID);
    await within(panel()).findByText('Scan submitted');

    view.unmount();
    await advance(POLL_INTERVAL_MS * 3);

    expect(functions.checkWorkspaceScan.invoke).not.toHaveBeenCalled();
  });
});

describe('Scans: continuing a scan from the history', () => {
  beforeEach(() => {
    database.MetadataSource.rows.push({
      id: SOURCE_ID,
      providerType: 'microsoft-fabric',
      displayName: 'Synthetic workspace',
      sourceIdentifier: WORKSPACE_ID,
      connectionStatus: 'not-tested',
      createdAt: '2030-01-10T08:00:00.000Z',
      updatedAt: '2030-01-10T08:00:00.000Z',
    });
    database.ScanRun.rows.push(
      {
        id: RUN_ID,
        source_id: SOURCE_ID,
        scanMode: 'full',
        status: 'running',
        startedAt: '2030-01-12T08:55:00.000Z',
        assetsDiscovered: 0,
        assetsUpdated: 0,
        providerScanId: '00000000-0000-4000-8000-0000000000d1',
        providerStatus: 'Running',
      },
      {
        id: '00000000-0000-4000-8000-0000000000c2',
        source_id: SOURCE_ID,
        scanMode: 'full',
        status: 'succeeded',
        startedAt: '2030-01-11T08:55:00.000Z',
        completedAt: '2030-01-11T08:57:00.000Z',
        assetsDiscovered: 6,
        assetsUpdated: 0,
      }
    );
  });

  function history() {
    return screen.getByRole('table', { name: 'Scan history' });
  }

  it('offers to check a scan that is still open, and only such a scan', async () => {
    await openScans();

    const buttons = within(history()).getAllByRole('button', {
      name: 'Check progress',
    });
    expect(buttons).toHaveLength(1);
    expect(buttons[0].closest('tr')).toHaveTextContent('Running');
  });

  it('picks the scan up and stores its result', async () => {
    functions.checkWorkspaceScan.invoke.mockResolvedValue(
      progress('Succeeded', true)
    );
    functions.retrieveWorkspaceScan.invoke.mockResolvedValue(summary());
    await openScans();

    fireEvent.click(
      within(history()).getByRole('button', { name: 'Check progress' })
    );
    await advance(0);

    expect(functions.checkWorkspaceScan.invoke.mock.calls[0][0]).toEqual({
      scanRunId: RUN_ID,
    });
    expect(functions.retrieveWorkspaceScan.invoke.mock.calls[0][0]).toEqual({
      scanRunId: RUN_ID,
    });
    expect(within(panel()).getByRole('status')).toHaveTextContent(
      'Scan completed'
    );
    expect(functions.startWorkspaceScan.invoke).not.toHaveBeenCalled();
  });

  it('marks the scan that is being followed instead of offering it again', async () => {
    functions.checkWorkspaceScan.invoke.mockResolvedValue(progress('Running'));
    await openScans();

    fireEvent.click(
      within(history()).getByRole('button', { name: 'Check progress' })
    );
    await advance(0);

    expect(
      within(history()).queryByRole('button', { name: 'Check progress' })
    ).toBeNull();
    expect(within(history()).getByText('Followed above')).toBeVisible();
    expect(scanButton()).toBeDisabled();
  });
});
