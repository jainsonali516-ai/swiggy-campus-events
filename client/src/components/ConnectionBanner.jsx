// Thin banner at the top of every page while the phone is offline or our
// server can't be reached. Live pages keep polling, so it hides by itself
// as soon as a request gets through again.
import { useEffect, useState } from 'react';

export default function ConnectionBanner() {
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [failing, setFailing] = useState(false);

  useEffect(() => {
    const onNet = (e) => setFailing(!e.detail);
    const goOff = () => setOffline(true);
    const goOn = () => setOffline(false);
    window.addEventListener('ce:net', onNet);
    window.addEventListener('offline', goOff);
    window.addEventListener('online', goOn);
    return () => {
      window.removeEventListener('ce:net', onNet);
      window.removeEventListener('offline', goOff);
      window.removeEventListener('online', goOn);
    };
  }, []);

  if (!offline && !failing) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] bg-ink px-4 py-2 text-center text-sm font-semibold text-white">
      {offline ? "You're offline." : "Can't reach the server."} Retrying automatically…
    </div>
  );
}
