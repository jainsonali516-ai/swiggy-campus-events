// Runs `load` now and then every `ms` milliseconds (live updates by polling).
// Stops when `enabled` is false or the page is closed. Pauses while the tab is hidden.
import { useEffect, useRef } from 'react';

export function usePolling(load, ms, enabled = true) {
  const saved = useRef(load);
  saved.current = load;

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const tick = () => { if (!stopped && document.visibilityState === 'visible') saved.current(); };
    const id = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick); // refresh right away when the tab comes back
    return () => { stopped = true; clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [ms, enabled]);
}
