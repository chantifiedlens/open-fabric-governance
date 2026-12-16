import { useEffect, useState, useSyncExternalStore } from 'react';

import {
  WorkspaceScanController,
  type ScanActivity,
} from '@/app/workspace-scan.controller';

export interface WorkspaceScan {
  activity: ScanActivity;
  start: (workspaceId: string) => void;
  resume: (scanRunId: string) => void;
  checkNow: () => void;
  dismiss: () => void;
}

/**
 * Gives a page one workspace scan to start and follow. `onRecordsChanged` is
 * called whenever the scan may have changed what the catalogue holds, so the
 * page can read its lists again.
 */
export function useWorkspaceScan(onRecordsChanged: () => void): WorkspaceScan {
  const [controller] = useState(() => new WorkspaceScanController());
  useEffect(() => {
    controller.notifyOnChange(onRecordsChanged);
  }, [controller, onRecordsChanged]);
  // Leaving the page stops the questions, not the scan.
  useEffect(() => () => controller.dispose(), [controller]);

  const activity = useSyncExternalStore(
    controller.subscribe,
    controller.getState
  );

  return {
    activity,
    start: (workspaceId) => void controller.start(workspaceId),
    resume: controller.resume,
    checkNow: controller.checkNow,
    dismiss: controller.dismiss,
  };
}