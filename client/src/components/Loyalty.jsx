// Loyalty card screens (rules on the server: server/src/loyalty.js).
// Students: stamps, Regular/Loyal discount, reward codes to use in the app or at the counter.
// Stall owners: turn it on/off, see how it's going, redeem a code a student shows at the counter.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Button, Card, Chip, ErrorBox } from './ui.jsx';

const dateOf = (sql) => new Date(sql.replace(' ', 'T') + 'Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });

// The logged-in student's card at one stall (null for everyone else)
export function useLoyaltyCard(stallId) {
  const { user } = useAuth();
  const [card, setCard] = useState(null);
  const load = useCallback(() => {
    if (user?.role !== 'student' || !stallId) { setCard(null); return; }
    api(`/loyalty/stall/${stallId}`).then((d) => setCard(d.card)).catch(() => setCard(null));
  }, [user, stallId]);
  useEffect(() => { load(); }, [load]);
  return [card, load];
}

// The same sums the server does, to show the price before paying (the server has the final say)
export function priceWithLoyalty(card, foodTotal, rewardId) {
  const percent = card?.on && card.tier ? card.tier.percent : 0;
  const discount = Math.round((foodTotal * percent) / 100);
  const reward = rewardId ? card?.rewards?.find((r) => r.id === rewardId) : null;
  const rewardDiscount = reward ? Math.min(reward.amount, foodTotal - discount) : 0;
  return { percent, discount, rewardDiscount, total: foodTotal - discount - rewardDiscount };
}

function Stamps({ have, of }) {
  return (
    <div className="flex gap-1.5" aria-label={`${have} of ${of} stamps`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={`grid h-7 w-7 place-items-center rounded-full text-sm ${i < have ? 'bg-brand text-white' : i === of - 1 ? 'border-2 border-dashed border-brand/50 text-brand' : 'border-2 border-line'}`}>
          {i < have ? '★' : i === of - 1 ? '🎁' : ''}
        </span>
      ))}
    </div>
  );
}

// A reward code, big enough to show at the counter
export function RewardCode({ reward, stallName }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-brand bg-brand-soft p-3 text-center" data-testid="reward-code">
      <p className="text-xs font-semibold text-brand">₹{reward.amount} off{stallName ? ` at ${stallName}` : ''} · use in the app or at the counter</p>
      <p className="mt-1 font-mono text-2xl font-extrabold tracking-[0.25em]">{reward.code}</p>
      <p className="text-[11px] text-muted">Valid till {dateOf(reward.expires_at)} · one use</p>
    </div>
  );
}

// The student's card at one stall
export function LoyaltyCard({ card, stallName, showCodes = true }) {
  if (!card || (!card.on && !card.rewards.length)) return null;
  const toReward = card.stamps_per_reward - card.stamps;
  return (
    <Card className="mt-3 p-4 md:max-w-2xl" data-testid="loyalty-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-extrabold">🎁 Your loyalty card{stallName ? <span className="font-semibold text-muted"> · {stallName}</span> : null}</p>
        {card.tier ? <Chip tone="green">{card.tier.label} · {card.tier.percent}% off every order</Chip> : <Chip>New customer</Chip>}
      </div>
      {card.on ? (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Stamps have={card.stamps} of={card.stamps_per_reward} />
            <p className="text-sm text-muted"><b className="text-ink">{toReward} more order{toReward > 1 ? 's' : ''}</b> for a ₹{card.reward_amount} reward</p>
          </div>
          <p className="mt-2 text-xs text-muted">
            {card.collected} order{card.collected === 1 ? '' : 's'} collected here through the app.
            {card.next_tier ? <> {card.next_tier.orders_to_go} more to become <b>{card.next_tier.label}</b> ({card.next_tier.percent}% off).</> : null}
            {' '}Only app orders earn stamps.
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">This stall has paused its loyalty card. Rewards you already earned still work until they expire.</p>
      )}
      {showCodes && card.rewards.length > 0 && (
        <div className="mt-3 space-y-2">{card.rewards.map((r) => <RewardCode key={r.id} reward={r} />)}</div>
      )}
    </Card>
  );
}

// Stall owner's panel: on/off, numbers, and "redeem a code at the counter"
export function VendorLoyalty({ stall }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [found, setFound] = useState(null); // reward looked up from the code
  const [msg, setMsg] = useState(null);     // { ok, text }

  const load = useCallback(() => {
    api(`/vendor/stalls/${stall.id}/loyalty`).then(setData).catch((e) => setError(e.message));
  }, [stall.id]);
  useEffect(() => { load(); }, [load]);

  async function toggle() {
    setBusy(true); setError('');
    try { await api(`/vendor/stalls/${stall.id}/loyalty`, { method: 'PATCH', body: { on: !data.on } }); load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function check(e) {
    e.preventDefault(); setMsg(null); setFound(null);
    if (!code.trim()) return;
    try { const d = await api('/vendor/loyalty/check', { method: 'POST', body: { code } }); setFound(d.reward); }
    catch (err) { setMsg({ ok: false, text: err.message }); }
  }
  async function redeem() {
    setBusy(true); setMsg(null);
    try {
      const d = await api('/vendor/loyalty/redeem', { method: 'POST', body: { code: found.code } });
      setMsg({ ok: true, text: `Done: give ${d.reward.student_name} ₹${d.reward.amount} off the bill. The code is now used.` });
      setFound(null); setCode(''); load();
    } catch (err) { setMsg({ ok: false, text: err.message }); } finally { setBusy(false); }
  }

  if (error && !data) return <div className="mt-3"><ErrorBox onRetry={load}>{error}</ErrorBox></div>;
  if (!data) return null;
  const { rules, stats } = data;
  const [loyal, regular] = rules.tiers;
  return (
    <Card className="mt-3 p-4" data-testid="vendor-loyalty">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-extrabold">🎁 Loyalty card {data.on ? <Chip tone="green">On</Chip> : <Chip>Off</Chip>}</p>
          <p className="text-xs text-muted">Bring students back. You give the discount, so it's your choice.</p>
        </div>
        <Button variant={data.on ? 'secondary' : 'primary'} className="px-3 py-2 text-sm" loading={busy && !found} onClick={toggle}>
          {data.on ? 'Turn off' : 'Turn on'}
        </Button>
      </div>
      <ul className="mt-2 space-y-0.5 text-sm text-muted">
        <li>• <b className="text-ink">{regular.label}</b> ({regular.min}+ app orders): {regular.percent}% off · <b className="text-ink">{loyal.label}</b> ({loyal.min}+): {loyal.percent}% off</li>
        <li>• Every {rules.stampsPerReward}th order: a ₹{rules.rewardAmount} reward code, valid {rules.rewardValidDays} days, usable in the app or at your counter</li>
        <li>• Only orders collected <b className="text-ink">through the app</b> earn stamps</li>
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2 text-center text-sm md:grid-cols-4">
        {[[stats.repeat_customers, 'Repeat customers'], [stats.regulars, 'Regulars (3+ orders)'],
          [`${stats.used_in_app} / ${stats.used_at_counter}`, 'Rewards used: app / counter'], [`₹${stats.discount_given}`, 'Discounts given in app (illustrative)']]
          .map(([v, l]) => <div key={l} className="rounded-xl bg-surface p-2"><p className="text-lg font-extrabold">{v}</p><p className="text-xs text-muted">{l}</p></div>)}
      </div>

      <form onSubmit={check} className="mt-4 border-t border-line pt-3">
        <p className="text-sm font-bold">Student showing a reward code at the counter?</p>
        <div className="mt-2 flex gap-2">
          <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setFound(null); setMsg(null); }}
            placeholder="e.g. K7M2QX" maxLength={12} aria-label="Reward code"
            className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2 font-mono uppercase tracking-widest outline-none placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus:border-brand" />
          <Button variant="secondary" className="px-3 py-2 text-sm" type="submit">Check code</Button>
        </div>
      </form>
      {found && (
        <div className="mt-2 rounded-xl bg-surface p-3 text-sm" data-testid="counter-reward">
          <p><b>{found.code}</b> · ₹{found.amount} off for <b>{found.student_name}</b></p>
          {found.status === 'used'
            ? <p className="mt-1 font-semibold text-nonveg">Already used ({found.used_where === 'counter' ? 'at the counter' : 'in the app'}) on {dateOf(found.used_at)}.</p>
            : found.expired
              ? <p className="mt-1 font-semibold text-nonveg">Expired on {dateOf(found.expires_at)}.</p>
              : <Button className="mt-2 w-full py-2 text-sm" loading={busy} onClick={redeem}>Give ₹{found.amount} off and mark used</Button>}
        </div>
      )}
      {msg && <p className={`mt-2 text-sm font-semibold ${msg.ok ? 'text-ok' : 'text-nonveg'}`}>{msg.text}</p>}
    </Card>
  );
}
