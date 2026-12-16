import { useSyncExternalStore } from 'react';

import { resolveSection, type AppSection } from './navigation';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function getHash(): string {
  return window.location.hash;
}

/**
 * The section selected by the location hash, for example `#/scans`.
 *
 * Hash-based navigation needs no server-side rewrite rules, so it works on
 * static hosting, both when the app is opened on its own and when Microsoft
 * Fabric embeds it in a frame.
 */
export function useCurrentSection(): AppSection {
  const hash = useSyncExternalStore(subscribe, getHash);
  return resolveSection(hash);
}
