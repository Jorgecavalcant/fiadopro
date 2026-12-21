import { useSyncExternalStore } from 'react';

const query = '(min-width: 960px)';
function subscribe(onChange: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
function getSnapshot() { return window.matchMedia(query).matches; }

export function useDesktopLayout() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
