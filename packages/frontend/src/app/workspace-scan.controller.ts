import {
  DataAccessError,
  checkWorkspaceScan,
  describeDataError,
  retrieveWorkspaceScan,
  startWorkspaceScan,
  type ScanFailureCode,
  type ScanSummary,
} from '@/data';

/**
 * Follows one workspace scan from its start to its result.
 *
 * The scanning service works asynchronously, so the app asks for the state
 * of a scan at intervals. Microsoft recommends 30 to 60 seconds between two
 * questions. Every wait and every retry here is bounded: when a limit is
 * reached the scan is left open and the person is told, instead of the app
 * asking for ever.
 *
 * Nothing here is needed for the scan itself to continue. Everything a scan
 * needs is in its record, so `resume` can pick up a scan that was started
 * earlier, in another tab or by someone else.
 */

/** The time between two questions about the state of a scan. */
export const POLL_INTERVAL_MS = 30_000;
/** The longest wait between two questions, whatever the service asks for. */
const MAX_POLL_INTERVAL_MS = 300_000;
/** The most questions asked about one scan before the app stops asking. */
export const MAX_CHECKS = 40;
/** The most failed attempts in a row before the app stops trying. */
const MAX_CONSECUTIVE_FAILURES = 3;
/** The most calls spent on storing one result. */
const MAX_STORE_CALLS = 20;

export type ScanActivity =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | {
      phase: 'running';
      scanRunId: string;
      /** What the scanning service last reported, when it has been asked. */
      providerStatus: string | null;
      isChecking: boolean;
      /** Something the person should know while waiting. */
      notice: string | null;
    }
  | {
      phase: 'storing';
      scanRunId: string;
      assetsProcessed: number | null;
      assetsDiscovered: number | null;
    }
  | { phase: 'succeeded'; summary: ScanSummary }
  | {
      phase: 'failed';
      message: string;
      code: ScanFailureCode | null;
      /** True when the scan can still be continued later. */
      stillOpen: boolean;
    };

const TRANSIENT: readonly ScanFailureCode[] = [
  'THROTTLED',
  'PROVIDER_UNAVAILABLE',
  'NOT_READY',
];

export class WorkspaceScanController {
  private state: ScanActivity = { phase: 'idle' };
  private readonly listeners = new Set<() => void>();
  /** Identifies the scan being followed. Late answers of another are dropped. */
  private session = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private checks = 0;
  private failures = 0;
  /** Shown for as long as this scan is followed, unless there is news. */
  private standingNotice: string | null = null;

  private onRecordsChanged: () => void = () => {};

  /** Sets what is called when the catalogue may have changed. */
  readonly notifyOnChange = (listener: () => void): void => {
    this.onRecordsChanged = listener;
  };

  readonly getState = (): ScanActivity => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Starts a scan of a workspace and follows it. */
  readonly start = async (workspaceId: string): Promise<void> => {
    const session = this.begin();
    this.set({ phase: 'starting' });

    let result;
    try {
      result = await startWorkspaceScan(workspaceId);
    } catch (error) {
      if (session === this.session) {
        this.fail(describeDataError(error), null, false);
      }
      return;
    }
    if (session !== this.session) return;

    if (result.ok) {
      this.onRecordsChanged();
      this.wait(session, result.scanRunId, result.providerStatus, null, null);
      return;
    }
    if (result.code === 'SCAN_IN_PROGRESS' && result.scanRunId) {
      this.standingNotice =
        'A scan of this workspace was already running. Its progress is shown here.';
      this.set({
        phase: 'running',
        scanRunId: result.scanRunId,
        providerStatus: null,
        isChecking: false,
        notice: this.standingNotice,
      });
      void this.check(session);
      return;
    }
    if (result.code !== 'INVALID_INPUT') this.onRecordsChanged();
    this.fail(result.message, result.code, false);
  };

  /** Follows a scan that was started earlier. */
  readonly resume = (scanRunId: string): void => {
    const session = this.begin();
    this.set({
      phase: 'running',
      scanRunId,
      providerStatus: null,
      isChecking: false,
      notice: null,
    });
    void this.check(session);
  };

  /** Asks about the scan now instead of at the next interval. */
  readonly checkNow = (): void => {
    if (this.state.phase !== 'running' || this.state.isChecking) return;
    this.clearTimer();
    void this.check(this.session);
  };

  /** Stops following and clears the outcome. An open scan stays open. */
  readonly dismiss = (): void => {
    this.begin();
    this.set({ phase: 'idle' });
  };

  /** Stops every timer. Late answers are ignored from here on. */
  readonly dispose = (): void => {
    this.session += 1;
    this.clearTimer();
  };

  private begin(): number {
    this.session += 1;
    this.clearTimer();
    this.checks = 0;
    this.failures = 0;
    this.standingNotice = null;
    return this.session;
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private set(state: ScanActivity): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  private fail(
    message: string,
    code: ScanFailureCode | null,
    stillOpen: boolean
  ): void {
    this.clearTimer();
    this.set({ phase: 'failed', message, code, stillOpen });
  }

  /** Shows the scan as running and asks again after the interval. */
  private wait(
    session: number,
    scanRunId: string,
    providerStatus: string | null,
    notice: string | null,
    retryAfterSeconds: number | null
  ): void {
    if (this.checks >= MAX_CHECKS) {
      this.fail(
        'The scan has not finished after a long wait. It is still open: check its progress later from the scan history.',
        null,
        true
      );
      return;
    }
    this.set({
      phase: 'running',
      scanRunId,
      providerStatus,
      isChecking: false,
      notice,
    });
    const delay = Math.min(
      MAX_POLL_INTERVAL_MS,
      Math.max(POLL_INTERVAL_MS, (retryAfterSeconds ?? 0) * 1000)
    );
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.check(session);
    }, delay);
  }

  /** Counts a failed attempt. Returns true when the limit is reached. */
  private failedTooOften(message: string): boolean {
    this.failures += 1;
    if (this.failures < MAX_CONSECUTIVE_FAILURES) return false;
    this.fail(
      `${message} The scan is still open: check its progress later from the scan history.`,
      null,
      true
    );
    return true;
  }

  private async check(session: number): Promise<void> {
    const state = this.state;
    if (
      session !== this.session ||
      state.phase !== 'running' ||
      state.isChecking
    ) {
      return;
    }
    const { scanRunId } = state;
    this.set({ ...state, isChecking: true });
    this.checks += 1;

    let result;
    try {
      result = await checkWorkspaceScan(scanRunId);
    } catch (error) {
      if (session !== this.session) return;
      const message = describeDataError(error);
      if (error instanceof DataAccessError && error.kind === 'app-identity') {
        // Asking again would get the same answer.
        this.fail(message, null, true);
      } else if (!this.failedTooOften(message)) {
        this.wait(session, scanRunId, state.providerStatus, message, null);
      }
      return;
    }
    if (session !== this.session) return;

    if (result.ok) {
      this.failures = 0;
      if (result.status === 'failed') {
        this.onRecordsChanged();
        this.fail(
          result.errorSummary ?? 'The scan failed.',
          'SCAN_FAILED',
          false
        );
      } else if (result.resultsReady || result.status === 'succeeded') {
        await this.store(session, scanRunId);
      } else {
        this.wait(
          session,
          scanRunId,
          result.providerStatus,
          this.standingNotice,
          null
        );
      }
      return;
    }

    if (TRANSIENT.includes(result.code)) {
      if (!this.failedTooOften(result.message)) {
        this.wait(
          session,
          scanRunId,
          state.providerStatus,
          result.message,
          result.retryAfterSeconds
        );
      }
      return;
    }
    this.onRecordsChanged();
    this.fail(result.message, result.code, result.runStatus === 'running');
  }

  /** Stores the result, in as many calls as that takes. */
  private async store(session: number, scanRunId: string): Promise<void> {
    this.set({
      phase: 'storing',
      scanRunId,
      assetsProcessed: null,
      assetsDiscovered: null,
    });

    for (let call = 0; call < MAX_STORE_CALLS; call += 1) {
      let result;
      try {
        result = await retrieveWorkspaceScan(scanRunId);
      } catch (error) {
        if (session !== this.session) return;
        this.onRecordsChanged();
        this.fail(
          `${describeDataError(error)} The scan is still open: check its progress from the scan history to continue.`,
          null,
          true
        );
        return;
      }
      if (session !== this.session) return;

      if (!result.ok) {
        this.onRecordsChanged();
        if (TRANSIENT.includes(result.code)) {
          if (!this.failedTooOften(result.message)) {
            this.wait(
              session,
              scanRunId,
              null,
              result.message,
              result.retryAfterSeconds
            );
          }
        } else {
          this.fail(result.message, result.code, result.runStatus === 'running');
        }
        return;
      }
      if (result.complete) {
        this.onRecordsChanged();
        this.set({ phase: 'succeeded', summary: result });
        return;
      }
      this.set({
        phase: 'storing',
        scanRunId,
        assetsProcessed: result.assetsProcessed,
        assetsDiscovered: result.assetsDiscovered,
      });
    }

    this.onRecordsChanged();
    this.fail(
      'Storing the result is taking longer than expected. The scan is still open: check its progress from the scan history to continue.',
      null,
      true
    );
  }
}