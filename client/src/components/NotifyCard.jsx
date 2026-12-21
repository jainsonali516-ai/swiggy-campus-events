// "Enable notifications" card on the order page (S5).
// Permission is asked only when the student taps the button, after the order is placed (FR-17).
// If push isn't possible, it explains the fallback: this page updates live (FR-18).
import { useEffect, useState } from 'react';
import { enablePush, permission, pushSupport } from '../lib/push.js';
import { Button } from './ui.jsx';

export default function NotifyCard({ order }) {
  const support = pushSupport();
  // granted|default|denied|error|checking|... ('checking' = allowed before, saving this device now)
  const [state, setState] = useState(() => (support !== 'ok' ? support : permission() === 'granted' ? 'checking' : permission()));
  const [busy, setBusy] = useState(false);

  // Already allowed earlier: make sure THIS order's device subscription is saved, without asking again
  useEffect(() => {
    if (support === 'ok' && permission() === 'granted') enablePush(order.id).then(setState);
  }, [order.id, support]);

  async function turnOn() {
    setBusy(true);
    setState(await enablePush(order.id));
    setBusy(false);
  }

  const box = 'rounded-card border p-4 text-sm';

  if (state === 'checking') {
    return <div className={`${box} border-line bg-surface text-muted`}>🔔 Setting up notifications…</div>;
  }

  if (state === 'granted') {
    return (
      <div className={`${box} border-ok/30 bg-ok-soft text-ok`}>
        <p className="font-bold">🔔 Notifications are on</p>
        <p className="mt-0.5 text-ink/80">We'll notify you when #{order.order_no} is ready, even if you close this tab.</p>
      </div>
    );
  }

  if (state === 'default') {
    return (
      <div className={`${box} border-brand/30 bg-brand-soft`}>
        <p className="font-bold">🔔 Get notified when it's ready</p>
        <p className="mt-0.5 text-muted">No need to keep this page open. We'll send a notification the moment your food is ready.</p>
        <Button className="mt-3 w-full !py-2.5" loading={busy} onClick={turnOn}>Enable notifications</Button>
      </div>
    );
  }

  // Fallbacks: push unavailable, so the live page + in-app banner do the job
  const why = {
    denied: 'Notifications are blocked for this site.',
    error: "Couldn't turn on notifications on this device.",
    'ios-needs-install': 'On iPhone, notifications work after you tap Share → "Add to Home Screen" and open the app from there.',
    insecure: 'Notifications need a secure (https) link.',
    unsupported: "This browser doesn't support notifications.",
  }[state] || "Notifications aren't available here.";

  return (
    <div className={`${box} border-line bg-surface`}>
      <p className="font-bold">🔕 {why}</p>
      <p className="mt-0.5 text-muted">Keep this page open: it updates live and shows a big green banner when your order is ready.</p>
    </div>
  );
}
