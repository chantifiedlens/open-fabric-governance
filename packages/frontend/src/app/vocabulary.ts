import type {
  ConnectionStatus,
  KnownProviderType,
  ScanMode,
  ScanStatus,
} from '@rayfin-app/shared';

import { humanise } from '@/lib/format';

/**
 * Labels for the vocabulary values stored in the catalogue.
 *
 * The database stores these as text, so a record may carry a value that this
 * version does not know. Every lookup therefore falls back to a readable
 * form of the stored value instead of failing or hiding it.
 */

export type Tone = 'positive' | 'negative' | 'active' | 'neutral';

interface Described {
  label: string;
  tone: Tone;
}

const PROVIDERS: Record<KnownProviderType, string> = {
  'microsoft-fabric': 'Microsoft Fabric',
};

const CONNECTION_STATUSES: Record<ConnectionStatus, Described> = {
  'not-tested': { label: 'Not tested', tone: 'neutral' },
  connected: { label: 'Connected', tone: 'positive' },
  failed: { label: 'Failed', tone: 'negative' },
  disabled: { label: 'Disabled', tone: 'neutral' },
};

const SCAN_STATUSES: Record<ScanStatus, Described> = {
  queued: { label: 'Queued', tone: 'neutral' },
  running: { label: 'Running', tone: 'active' },
  succeeded: { label: 'Succeeded', tone: 'positive' },
  failed: { label: 'Failed', tone: 'negative' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

const SCAN_MODES: Record<ScanMode, string> = {
  full: 'Full',
  incremental: 'Incremental',
};

function lookup<T>(table: Record<string, T>, value: string): T | undefined {
  return Object.hasOwn(table, value) ? table[value] : undefined;
}

export function providerLabel(value: string): string {
  return lookup(PROVIDERS, value) ?? humanise(value);
}

export function describeConnectionStatus(value: string): Described {
  return (
    lookup(CONNECTION_STATUSES, value) ?? {
      label: humanise(value),
      tone: 'neutral',
    }
  );
}

export function describeScanStatus(value: string): Described {
  return (
    lookup(SCAN_STATUSES, value) ?? { label: humanise(value), tone: 'neutral' }
  );
}

export function scanModeLabel(value: string): string {
  return lookup(SCAN_MODES, value) ?? humanise(value);
}

export function assetTypeLabel(value: string): string {
  return humanise(value);
}