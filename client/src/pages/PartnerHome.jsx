// Swiggy team dashboard (swiggy accounts only), in two tabs:
//   Food checks: approve each stall's food licence (FSSAI) before it can sell.
//                A stall goes live only when the organiser AND the Swiggy team approve it.
//   Payments:    how the money from campus orders is split (ILLUSTRATIVE figures: demo payments only).
// The college organiser keeps the event, societies, students and QR codes.
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import { Button, Card, Chip, EmptyState, ErrorBox, FullPageSpinner, Input } from '../components/ui.jsx';
import { Rating, ReviewSummary, StallPhotos } from '../components/food.jsx';
import { PartnerVendorRequests } from '../components/EventPlanner.jsx';

const TABS = [['checks', 'Food checks'], ['top', 'Top stalls'], ['requests', 'Vendor requests'], ['payments', 'Payments']];
const TONE = { approved: 'green', pending: 'orange', rejected: 'red' };
const WORD = { approved: 'approved', pending: 'waiting', rejected: 'rejected' };
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function useLoad(path, poll) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), [path]);
  useEffect(() => { load(); }, [load]);
  usePolling(load, poll || 60000, Boolean(poll));
  return { data, error, load };
}

function Stat({ value, label, highlight }) {
  return (
    <div className={`rounded-card border p-4 ${highlight ? 'border-brand/40 bg-brand-soft' : 'border-line bg-white'}`}>
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

// ---------------- Food checks ----------------
function StallCard({ s, onDone }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function decide(action) {
    if (action === 'reject' && !rejecting) { setRejecting(true); return; }
    setBusy(action); setError('');
    try {
      await api(`/partner/stalls/${s.id}/${action}`, { method: 'POST', body: action === 'reject' ? { reason } : undefined });
      setRejecting(false); setReason('');
      await onDone();
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  const waiting = s.swiggy_status === 'pending' && s.status !== 'rejected';
  return (
    <Card className={`p-4 ${waiting ? 'border-brand/50' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-extrabold">{s.name}</h3>
          <p className="text-xs text-muted">{s.tag} · {s.society_name ? `by ${s.society_name}` : 'Outside vendor'} · {s.owner_name}</p>
        </div>
        <Chip tone={TONE[s.status]}>{s.status === 'approved' ? 'Live' : s.status}</Chip>
      </div>

      <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
        <div className="flex justify-between gap-2"><span className="text-muted">FSSAI licence no.</span><span className="font-mono font-semibold">{s.fssai_no || 'not given'}</span></div>
        <div className="mt-1 flex justify-between gap-2"><span className="text-muted">Menu</span><span>{s.published_items} items{s.nonveg_items ? ` · ${s.nonveg_items} non-veg` : ' · all veg'}</span></div>
      </div>

      {/* Photos the stall owner uploaded: helps the hygiene check */}
      {s.photo_ids?.length > 0
        ? <div className="mt-3"><p className="mb-1 text-xs font-semibold text-muted">Stall photos ({s.photo_ids.length}): tap to enlarge</p><StallPhotos stallId={s.id} ids={s.photo_ids} size="h-20 w-28" /></div>
        : <p className="mt-3 text-xs text-muted">📷 No stall photos uploaded yet</p>}

      {/* The two halves of the approval */}
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <Chip tone={TONE[s.swiggy_status]}>Swiggy food check: {WORD[s.swiggy_status]}</Chip>
        <Chip tone={TONE[s.organiser_status]}>Organiser (stall space): {WORD[s.organiser_status]}</Chip>
      </div>
      {s.swiggy_status === 'rejected' && s.swiggy_note && <p className="mt-2 text-xs text-nonveg">Reason: {s.swiggy_note}</p>}

      {rejecting && (
        <div className="mt-3">
          <Input label="Why? (the stall owner sees this)" placeholder="e.g. Licence number doesn't match" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      )}
      {error && <div className="mt-2"><ErrorBox>{error}</ErrorBox></div>}

      {waiting || rejecting ? (
        <div className="mt-3 flex gap-2">
          {rejecting && <Button variant="secondary" className="!py-2 text-sm" onClick={() => { setRejecting(false); setReason(''); }}>Cancel</Button>}
          <Button variant="danger" className="!py-2 text-sm" loading={busy === 'reject'} disabled={Boolean(busy)} onClick={() => decide('reject')}>
            {rejecting ? 'Confirm reject' : 'Reject'}
          </Button>
          {!rejecting && <Button className="flex-1 !bg-ok !py-2 text-sm" loading={busy === 'approve'} onClick={() => decide('approve')}>Approve food check</Button>}
        </div>
      ) : (
        <div className="mt-2 flex gap-3 text-xs font-semibold">
          {s.status === 'approved' && <Link to={`/board/${s.id}`} target="_blank" className="text-brand">Live board ↗</Link>}
          {s.swiggy_status === 'approved'
            ? <button onClick={() => decide('reject')} className="text-muted underline">Withdraw approval</button>
            : <button onClick={() => decide('approve')} className="text-muted underline">Approve instead</button>}
        </div>
      )}
      {s.swiggy_status === 'approved' && s.organiser_status === 'pending' && (
        <p className="mt-2 text-xs text-muted">Food check done. It goes live when the organiser gives it a stall space.</p>
      )}
    </Card>
  );
}

function FoodChecks() {
  const overview = useLoad('/partner/overview', 10000);
  const { data, error, load } = useLoad('/partner/stalls', 10000);
  if (!data) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  const o = overview.data;
  const reload = async () => { await Promise.all([load(), overview.load()]); };

  return (
    <div className="space-y-4">
      {o && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-4">
          <Stat value={o.pendingChecks} label="Waiting for your food check" highlight={o.pendingChecks > 0} />
          <Stat value={o.verifiedStalls} label="Stalls you approved" />
          <Stat value={o.liveStalls} label="Live at the fest" />
          <Stat value={o.orders} label="Orders so far" />
        </div>
      )}
      <p className="rounded-xl bg-surface p-3 text-sm text-muted">
        A stall can sell only after <b className="text-ink">two approvals</b>: your <b className="text-ink">food check</b> (licence and hygiene)
        and the college <b className="text-ink">organiser</b> (a space at the fest). Licence numbers here are demo data.
      </p>
      {data.stalls.length === 0 ? <Card><EmptyState icon="🏪" title="No stalls yet" /></Card> : (
        <div className="space-y-2 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0">
          {data.stalls.map((s) => <StallCard key={s.id} s={s} onDone={reload} />)}
        </div>
      )}
    </div>
  );
}

// ---------------- Top stalls ----------------
// Live stalls ranked by sales, with student ratings. Low-rated stalls get a food quality warning.
function TopStalls() {
  const { data, error, load } = useLoad('/partner/top-stalls', 10000);
  if (!data) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  const list = data.stalls;
  const max = Math.max(1, ...list.map((s) => s.food_total));
  const flagged = list.filter((s) => s.needs_check);
  const medal = ['🥇', '🥈', '🥉'];

  return (
    <div className="space-y-4">
      {flagged.length > 0 && (
        <div className="rounded-card border border-nonveg/30 bg-nonveg/5 p-4 text-sm">
          <p className="font-extrabold text-nonveg">⚠ {flagged.length} stall{flagged.length > 1 ? 's need' : ' needs'} a food quality check</p>
          {flagged.map((s) => (
            <div key={s.id} className="mt-2">
              <p><b>{s.name}</b>: rated {s.avg_rating} by {s.review_count} students{s.latest_complaint ? <> · latest complaint: "{s.latest_complaint}"</> : null}</p>
              <div className="md:max-w-2xl"><ReviewSummary stallId={s.id} compact /></div>
            </div>
          ))}
          <p className="mt-1 text-xs text-muted">Visit the stall, or withdraw its approval on the Food checks tab.</p>
        </div>
      )}

      {/* Top 3 */}
      <div className="grid gap-3 md:grid-cols-3">
        {list.slice(0, 3).map((s, i) => (
          <Card key={s.id} className={`p-4 ${i === 0 ? 'border-brand/50 bg-brand-soft' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="text-3xl">{medal[i]}</span>
              <Rating avg={s.avg_rating} count={s.review_count} />
            </div>
            <h3 className="mt-1 text-lg font-extrabold">{s.name}</h3>
            <p className="text-xs text-muted">{s.tag}{s.society_name ? ` · by ${s.society_name}` : ''}</p>
            <p className="mt-2 text-2xl font-extrabold">{rupees(s.food_total)}</p>
            <p className="text-xs text-muted">{s.orders} orders · Swiggy earned {rupees(s.swiggy_earned)}</p>
          </Card>
        ))}
      </div>

      {/* Full ranking */}
      <Card className="p-4 md:p-5">
        <h2 className="mb-2 font-extrabold">All live stalls, by sales</h2>
        <ol className="space-y-3">
          {list.map((s) => (
            <li key={s.id}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate"><b className="mr-1.5 text-muted">#{s.rank}</b><b>{s.name}</b>
                  {s.needs_check && <span className="ml-1.5 text-xs font-bold text-nonveg">⚠ check</span>}</span>
                <span className="flex shrink-0 items-center gap-2"><Rating avg={s.avg_rating} count={s.review_count} /><span className="w-16 text-right font-semibold">{rupees(s.food_total)}</span></span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-surface"><div className="h-2 rounded-full bg-brand" style={{ width: `${(s.food_total / max) * 100}%` }} /></div>
              <p className="mt-0.5 text-xs text-muted">{s.orders} orders</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-faint">Sales are food totals of paid orders (illustrative figures). Ratings come from students after they collect their food. A stall is flagged when 3+ students rate it below 3.5.</p>
      </Card>
    </div>
  );
}

// ---------------- Payments ----------------
function Payments() {
  const { data, error, load } = useLoad('/partner/payments', 5000);
  if (!data) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  const { rates, totals, perStall, recent } = data;
  const vendorPct = 100 - rates.swiggy_commission_pct - rates.organiser_share_pct;
  const paid = 100 + rates.platform_fee; // the bar shows what the student pays for ₹100 of food
  const pct = (n) => `${(n / paid) * 100}%`;

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 rounded-full bg-[#fff6d6] px-2.5 py-1 text-xs font-bold text-[#8a6400]">
        ⚠ ILLUSTRATIVE figures · no real money moves
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-4">
        <Stat value={rupees(totals.student_paid)} label={`Students paid (${totals.orders} orders)`} />
        <Stat value={rupees(totals.swiggy_earned)} label="Swiggy earned (fees + commission)" highlight />
        <Stat value={rupees(totals.organiser_share)} label={`Organiser's share (${rates.organiser_share_pct}%)`} />
        <Stat value={rupees(totals.vendor_payout)} label="Paid to stalls" />
      </div>

      <div className="space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">
        {/* How one order is split */}
        <Card className="p-4 md:p-5">
          <h2 className="font-extrabold">How every order is split</h2>
          <p className="text-sm text-muted">Example: ₹100 of food</p>
          <div className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between"><span>Student pays</span><b>₹{100 + rates.platform_fee} <span className="font-normal text-muted">(₹100 food + ₹{rates.platform_fee} platform fee)</span></b></div>
            <div className="flex justify-between"><span>Swiggy keeps</span><b>₹{rates.platform_fee + rates.swiggy_commission_pct} <span className="font-normal text-muted">(fee + {rates.swiggy_commission_pct}%)</span></b></div>
            <div className="flex justify-between"><span>Organiser gets</span><b>₹{rates.organiser_share_pct} <span className="font-normal text-muted">({rates.organiser_share_pct}%)</span></b></div>
            <div className="flex justify-between"><span>Stall gets</span><b>₹{vendorPct} <span className="font-normal text-muted">({vendorPct}%)</span></b></div>
          </div>
          {/* Bar: who gets what */}
          <div className="mt-3 flex h-3 overflow-hidden rounded-full">
            <div className="bg-ok" style={{ width: pct(vendorPct) }} title="Stall" />
            <div className="bg-brand" style={{ width: pct(rates.swiggy_commission_pct + rates.platform_fee) }} title="Swiggy" />
            <div className="bg-[#5b6cff]" style={{ width: pct(rates.organiser_share_pct) }} title="Organiser" />
          </div>
          <div className="mt-1.5 flex gap-3 text-[11px] text-muted">
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-ok" />Stall</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-brand" />Swiggy</span>
            <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#5b6cff]" />Organiser</span>
          </div>
        </Card>

        {/* Per stall */}
        <Card className="p-4 md:p-5">
          <h2 className="mb-2 font-extrabold">Per stall</h2>
          {perStall.length === 0 ? <p className="text-sm text-muted">No orders yet.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="py-1 font-semibold">Stall</th><th className="font-semibold">Sales</th><th className="font-semibold">Swiggy</th><th className="font-semibold">Stall gets</th></tr></thead>
              <tbody>
                {perStall.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="py-1.5 pr-2 font-semibold">{p.name} <span className="font-normal text-faint">· {p.orders}</span></td>
                    <td>{rupees(p.food_total)}</td><td className="text-brand">{rupees(p.swiggy_earned)}</td><td>{rupees(p.vendor_payout)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      {/* Latest orders */}
      <Card className="overflow-x-auto p-4 md:p-5">
        <h2 className="mb-2 font-extrabold">Latest orders</h2>
        <table className="w-full min-w-[520px] text-sm">
          <thead><tr className="text-left text-xs text-muted">
            <th className="py-1 font-semibold">Order</th><th className="font-semibold">Stall</th><th className="font-semibold">Student paid</th>
            <th className="font-semibold">Swiggy</th><th className="font-semibold">Organiser</th><th className="font-semibold">Stall</th>
          </tr></thead>
          <tbody>
            {recent.map((o) => (
              <tr key={o.id} className="border-t border-line">
                <td className="py-1.5 font-bold">{o.order_no}</td><td className="pr-2">{o.stall_name}</td>
                <td>{rupees(o.total + o.platform_fee)}</td><td className="text-brand">{rupees(o.platform_fee + o.swiggy_commission)}</td>
                <td>{rupees(o.organiser_share)}</td><td>{rupees(o.vendor_payout)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-faint">Updates every 5 seconds. Rejected orders are refunded, so they are not counted.</p>
      </Card>
    </div>
  );
}

export default function PartnerHome() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'checks';
  const { data: overview } = useLoad('/partner/overview', 10000);
  const badge = overview?.pendingChecks || 0;

  return (
    <AppShell title="Swiggy team" width="wide">
      <div className="sticky top-[57px] z-10 border-b border-line bg-white md:rounded-t-card">
        <div className="flex gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] md:px-6 md:py-3">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setParams({ tab: k })}
              className={`relative shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-ink text-white' : 'text-muted hover:bg-surface'}`}>
              {label}
              {k === 'checks' && badge > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 text-[11px] text-white">{badge}</span>}
              {k === 'requests' && overview?.vendorRequests > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 text-[11px] text-white">{overview.vendorRequests}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="p-4 pb-10 md:p-8">
        <p className="mb-4 text-sm text-muted">
          You check the food and handle payments. The college organiser runs the event: stall spaces, societies, students and QR codes.
        </p>
        {tab === 'checks' && <FoodChecks />}
        {tab === 'top' && <TopStalls />}
        {tab === 'requests' && <PartnerVendorRequests />}
        {tab === 'payments' && <Payments />}
      </div>
    </AppShell>
  );
}
