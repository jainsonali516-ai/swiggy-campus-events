// /rewards: the student's loyalty cards at every stall, and reward codes to show at the counter.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import AppShell from '../components/AppShell.jsx';
import { EmptyState, ErrorBox, FullPageSpinner } from '../components/ui.jsx';
import { LoyaltyCard } from '../components/Loyalty.jsx';

export default function RewardsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = () => api('/loyalty/mine').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (error && !data) return <AppShell width="medium"><div className="p-4"><ErrorBox onRetry={load}>{error}</ErrorBox></div></AppShell>;
  if (!data) return <AppShell width="medium"><FullPageSpinner /></AppShell>;
  const { cards, used, rules } = data;
  const [loyal, regular] = rules.tiers;
  const withRewards = cards.filter((c) => c.rewards.length).length;
  const started = cards.filter((c) => c.collected > 0 || c.rewards.length); // full card only where you have stamps or rewards
  const others = cards.filter((c) => c.on && !c.collected && !c.rewards.length);

  return (
    <AppShell width="medium">
      <div className="p-4 md:p-8">
        <h1 className="text-2xl font-extrabold">🎁 My rewards</h1>
        <p className="text-sm text-muted">Order from the same stall again and save. {withRewards ? <b className="text-ink">You have rewards to use.</b> : null}</p>

        <div className="mt-3 rounded-card bg-brand-soft p-4 text-sm">
          <p className="font-bold">How it works</p>
          <ul className="mt-1 space-y-0.5 text-muted">
            <li>• Every order you collect through the app is a stamp at that stall.</li>
            <li>• {regular.min}+ orders at a stall: <b className="text-ink">{regular.label}, {regular.percent}% off</b>. {loyal.min}+: <b className="text-ink">{loyal.label}, {loyal.percent}% off</b>. Taken off automatically.</li>
            <li>• Every {rules.stampsPerReward}th order: a <b className="text-ink">₹{rules.rewardAmount} reward code</b>. Use it in the app, or show it at the stall counter when you walk up and pay there.</li>
          </ul>
          <p className="mt-2 text-xs text-faint">Concept prototype: example settings, each stall chooses to join. Amounts are illustrative.</p>
        </div>

        {started.length === 0 && <EmptyState icon="🎟️" title="No loyalty cards yet">Order from a stall and collect your food to get your first stamp.</EmptyState>}
        {started.map((c) => (
          <div key={c.stall_id}>
            <LoyaltyCard card={c} stallName={c.stall_name} />
            <Link to={`/e/${c.event_slug}/s/${c.stall_id}`} className="ml-1 mt-1 inline-block text-sm font-semibold text-brand">Order from {c.stall_name} →</Link>
          </div>
        ))}

        {others.length > 0 && (
          <div className="mt-6" data-testid="other-stalls">
            <h2 className="font-extrabold">More stalls with a loyalty card</h2>
            <p className="text-sm text-muted">Order and collect once to get your first stamp.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {others.map((c) => (
                <Link key={c.stall_id} to={`/e/${c.event_slug}/s/${c.stall_id}`} className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:border-brand hover:text-brand">
                  {c.stall_name} →
                </Link>
              ))}
            </div>
          </div>
        )}

        {used.length > 0 && (
          <div className="mt-6">
            <h2 className="font-extrabold">Used rewards</h2>
            <ul className="mt-1 divide-y divide-line text-sm">
              {used.map((u) => (
                <li key={u.code} className="flex justify-between py-2 text-muted">
                  <span><span className="font-mono">{u.code}</span> · {u.stall_name}</span>
                  <span>₹{u.amount} off · {u.used_where === 'counter' ? 'at the counter' : 'in the app'}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </AppShell>
  );
}
