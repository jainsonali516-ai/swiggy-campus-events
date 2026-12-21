// NEW-3: demo checkout result (/swiggy/demo/:code). Fake order ID + a SIMULATED tracking
// timeline that moves forward on a timer: Confirmed -> Preparing -> Out for delivery -> Delivered.
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import { Card, ErrorBox, FullPageSpinner } from '../components/ui.jsx';
import { VegDot } from '../components/food.jsx';

const ICON = { confirmed: '✅', preparing: '👩‍🍳', out_for_delivery: '🛵', delivered: '🎉' };

export default function SwiggyDemoOrder() {
  const { code } = useParams();
  const [o, setO] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/swiggy/demo-orders/${code}`).then(setO).catch((e) => setError(e.message));
  }, [code]);
  useEffect(() => { load(); }, [load]);
  usePolling(load, 3000, o?.status !== 'delivered');

  if (!o && error) return <AppShell title="Demo order" width="medium"><div className="p-4 md:p-8"><ErrorBox onRetry={load}>{error}</ErrorBox></div></AppShell>;
  if (!o) return <AppShell title="Demo order" width="medium"><FullPageSpinner /></AppShell>;

  const current = o.timeline.filter((s) => s.done).pop();

  return (
    <AppShell title="Demo order" width="medium">
      <div className="space-y-3 p-4 pb-10 md:p-8">
        <div className="rounded-card border-2 border-dashed border-[#f5b400] bg-[#fff8e1] p-3 text-center text-sm font-bold text-[#7a5a00]">
          ⚠ DEMO CHECKOUT: no real Swiggy order was placed.<br />
          <span className="font-semibold">The order ID and tracking below are simulated.</span>
        </div>

        <Card className="p-5 text-center">
          <div className="text-5xl">{ICON[current.key]}</div>
          <p className="mt-2 text-2xl font-extrabold">{current.label}</p>
          <p className="text-sm text-muted">{o.restaurant_name}</p>
          <p className="mt-2 inline-block rounded-full bg-surface px-3 py-1 font-mono text-xs font-bold text-muted">Demo order ID: {o.code}</p>
        </Card>

        <Card className="p-4">
          <h2 className="mb-3 font-extrabold">Tracking <span className="text-xs font-semibold text-faint">(simulated)</span></h2>
          <ol>
            {o.timeline.map((s, i) => {
              const isCurrent = s.key === current.key && s.key !== 'delivered';
              return (
                <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < o.timeline.length - 1 && <span className={`absolute left-[11px] top-6 h-[calc(100%-20px)] w-0.5 ${o.timeline[i + 1].done ? 'bg-ok' : 'bg-line'}`} />}
                  <span className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    s.done && !isCurrent ? 'bg-ok text-white' : isCurrent ? 'bg-brand text-white [animation:pulse-ring_1.4s_infinite]' : 'border-2 border-line bg-white text-faint'}`}>
                    {s.done && !isCurrent ? '✓' : i + 1}
                  </span>
                  <span className={`font-bold ${s.done ? 'text-ink' : 'text-faint'}`}>{s.label}</span>
                </li>
              );
            })}
          </ol>
        </Card>

        <Card className="p-4 text-sm">
          <h2 className="mb-2 font-extrabold">Items</h2>
          {o.items.map((i) => (
            <div key={i.menu_item_id} className="flex items-center justify-between py-0.5">
              <span className="flex items-center gap-2"><VegDot veg={i.is_veg} size={11} />{i.quantity} × {i.name}</span><span>₹{i.total}</span>
            </div>
          ))}
          <div className="mt-2 flex justify-between border-t border-line pt-2 font-extrabold">
            <span>Total <span className="font-semibold text-faint">(not charged)</span></span><span>₹{o.total}</span>
          </div>
          <p className="mt-2 text-xs text-faint">{o.simulated_cart ? 'Cart and bill used saved Swiggy data (simulated).' : 'Cart and bill came from Swiggy via Swiggy MCP. The Swiggy cart has been cleared.'}</p>
        </Card>

        <Link to="/" className="block rounded-card border border-line bg-white py-3 text-center text-sm font-semibold">← Back to the fest</Link>
      </div>
    </AppShell>
  );
}
