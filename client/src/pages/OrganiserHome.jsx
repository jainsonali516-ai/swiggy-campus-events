// S10 + S11: Organiser dashboard (organiser accounts only), in tabs:
//   Overview (stats) · Approvals (societies + stalls) · Students (registrations)
//   QR codes · Event (create/edit) · Plan & vendors (event type, stalls needed, finding vendors)
//   Swiggy (one-time "Connect Swiggy")
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import { Button, Card, Chip, EmptyState, ErrorBox, FullPageSpinner, Input } from '../components/ui.jsx';
import { OrganiserPlan } from '../components/EventPlanner.jsx';

const TABS = [
  ['overview', 'Overview'], ['approvals', 'Approvals'], ['students', 'Students'],
  ['qr', 'QR codes'], ['event', 'Event'], ['plan', 'Plan & vendors'], ['swiggy', 'Swiggy'],
];
const TONE = { approved: 'green', pending: 'orange', rejected: 'red' };
const WORD = { approved: 'approved', pending: 'waiting', rejected: 'rejected' };
const fmtTime = (sql) => new Date(sql.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Loads a URL and reloads it every `poll` ms (if given)
function useLoad(path, poll) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), [path]);
  useEffect(() => { load(); }, [load]);
  usePolling(load, poll || 60000, Boolean(poll));
  return { data, error, load };
}

function Stat({ value, label, tone }) {
  return (
    <div className={`rounded-card border p-4 ${tone === 'orange' && value ? 'border-brand/40 bg-brand-soft' : 'border-line bg-white'}`}>
      <div className="text-2xl font-extrabold">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

// ---------------- Overview ----------------
function Overview({ goTo }) {
  const stats = useLoad('/organiser/stats', 5000);
  const overview = useLoad('/organiser/overview', 5000);
  if (!stats.data || !overview.data) return stats.error ? <ErrorBox onRetry={stats.load}>{stats.error}</ErrorBox> : <FullPageSpinner />;
  const s = stats.data; const o = overview.data;
  const statusRows = [['placed', 'Placed'], ['preparing', 'Preparing'], ['ready', 'Ready'], ['collected', 'Collected'], ['rejected', 'Rejected']];
  const max = Math.max(1, ...s.perStall.map((p) => p.orders));

  return (
    <div className="space-y-4">
      {(o.pendingStalls + o.pendingSocieties > 0) && (
        <button onClick={() => goTo('approvals')} className="flex w-full items-center justify-between rounded-card bg-brand p-4 text-left text-white">
          <span><b>{o.pendingStalls + o.pendingSocieties} waiting for approval</b><br /><span className="text-sm opacity-90">{o.pendingStalls} stall(s), {o.pendingSocieties} society(ies)</span></span>
          <span className="font-bold">Review →</span>
        </button>
      )}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5 md:gap-4 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
        <Stat value={s.totalOrders} label="Orders so far" />
        <Stat value={`₹${s.revenue}`} label="Order value (demo payments)" />
        <Stat value={`₹${s.organiserEarnings}`} label="Your share: 3% of every order (illustrative)" />
        <Stat value={s.registrations} label="Students registered" />
        <Stat value={o.approvedStalls} label="Live stalls" />
      </div>
      <div className="space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0">
      <Card className="p-4 md:p-5">
        <h2 className="mb-3 font-extrabold">Orders by status</h2>
        <div className="grid grid-cols-5 gap-1 text-center">
          {statusRows.map(([k, label]) => (
            <div key={k} className="rounded-xl bg-surface px-1 py-2">
              <div className="text-lg font-extrabold">{s.byStatus[k] || 0}</div>
              <div className="text-[10px] font-semibold text-muted md:text-xs">{label}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-4 md:p-5">
        <h2 className="mb-3 font-extrabold">Orders per stall</h2>
        <ul className="space-y-2.5">
          {s.perStall.map((p) => (
            <li key={p.id}>
              <div className="flex justify-between text-sm"><span className="font-semibold">{p.name}</span><span className="text-muted">{p.orders} order{p.orders === 1 ? '' : 's'} · ₹{p.revenue}</span></div>
              <div className="mt-1 h-2 rounded-full bg-surface"><div className="h-2 rounded-full bg-brand" style={{ width: `${(p.orders / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-faint">Updates every 5 seconds.</p>
      </Card>
      </div>
    </div>
  );
}

// ---------------- Approvals ----------------
function Approvals() {
  const soc = useLoad('/organiser/societies');
  const st = useLoad('/organiser/stalls');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function decide(kind, id, action) {
    setBusy(`${kind}${id}`); setError('');
    try { await api(`/organiser/${kind}/${id}/${action}`, { method: 'POST' }); await (kind === 'societies' ? soc.load() : st.load()); }
    catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  async function setCountsAs(id, category) {
    setBusy(`cat${id}`); setError('');
    try { await api(`/organiser/stalls/${id}/category`, { method: 'PATCH', body: { category: category || null } }); await st.load(); }
    catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  const Actions = ({ kind, item }) => (
    <div className="mt-3 flex gap-2">
      {item.status !== 'rejected' && <Button variant="danger" className="!py-2 text-sm" disabled={Boolean(busy)} onClick={() => decide(kind, item.id, 'reject')}>Reject</Button>}
      {item.status !== 'approved' && <Button className="flex-1 !bg-ok !py-2 text-sm" loading={busy === `${kind}${item.id}`} onClick={() => decide(kind, item.id, 'approve')}>Approve</Button>}
    </div>
  );

  if (!soc.data || !st.data) return <FullPageSpinner />;
  return (
    <div className="space-y-5">
      {error && <ErrorBox>{error}</ErrorBox>}
      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-muted">Societies ({soc.data.societies.length})</h2>
        <div className="space-y-2 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0">
          {soc.data.societies.map((s) => (
            <Card key={s.id} className={`p-4 ${s.status === 'pending' ? 'border-brand/50' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><h3 className="font-extrabold">{s.name}</h3><p className="text-xs text-muted">{s.college}</p></div>
                <Chip tone={TONE[s.status]}>{s.status}</Chip>
              </div>
              {s.description && <p className="mt-2 text-sm">{s.description}</p>}
              <p className="mt-2 text-xs text-muted">Contact: {s.contact_name} · {s.contact_email} · {s.phone}<br />Registered by {s.owner_email} · {s.stall_count} stall(s)</p>
              {s.status === 'pending' ? <Actions kind="societies" item={s} /> : null}
            </Card>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-1 text-sm font-extrabold uppercase tracking-wide text-muted">Stalls ({st.data.stalls.length})</h2>
        <p className="mb-2 text-xs text-muted">You give each stall a space at the fest. The Swiggy team checks its food licence. Students see a stall only after both approve.</p>
        <div className="space-y-2 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0">
          {st.data.stalls.map((s) => (
            <Card key={s.id} className={`p-4 ${s.organiser_status === 'pending' && s.status !== 'rejected' ? 'border-brand/50' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-extrabold">{s.name} <span className="text-xs font-semibold text-faint">({s.order_prefix}-…)</span></h3>
                  <p className="text-xs text-muted">{s.tag} · {s.society_name ? `by ${s.society_name}` : 'Outside vendor'} · {s.owner_name} ({s.owner_email})</p>
                </div>
                <Chip tone={TONE[s.status]}>{s.status === 'approved' ? 'Live' : s.status}</Chip>
              </div>
              {/* Two approvals: you (stall space) + Swiggy team (food licence check) */}
              <div className="mt-2 flex flex-wrap gap-2">
                <Chip tone={TONE[s.organiser_status]}>You (stall space): {WORD[s.organiser_status]}</Chip>
                <Chip tone={TONE[s.swiggy_status]}>Swiggy food check: {WORD[s.swiggy_status]}</Chip>
              </div>
              {s.swiggy_status === 'rejected' && s.swiggy_note && <p className="mt-1 text-xs text-nonveg">Swiggy: {s.swiggy_note}</p>}
              <p className="mt-2 text-xs text-muted">
                Menu: {s.published_items} published{s.draft_items ? `, ${s.draft_items} draft` : ''}
                {s.imported_items ? ` · ${s.imported_items} started from a Swiggy template` : ''}
              </p>
              {s.status !== 'rejected' && (
                <label className="mt-2 flex items-center gap-2 text-xs text-muted" data-testid="counts-as">
                  Counts in your plan as
                  <select value={s.category || ''} disabled={busy === `cat${s.id}`} onChange={(e) => setCountsAs(s.id, e.target.value)}
                    className="rounded-lg border border-line bg-white px-2 py-1 text-xs font-semibold text-ink">
                    <option value="">{s.category ? 'Guess from cuisine' : `${st.data.categories.find((c) => c.key === s.counts_as)?.label || 'Not counted'} (guessed)`}</option>
                    {st.data.categories.map((c) => <option key={c.key} value={c.key}>{c.icon} {c.label}</option>)}
                  </select>
                </label>
              )}
              {s.status === 'pending' && s.published_items === 0 && <p className="mt-1 text-xs font-semibold text-brand">No published items yet</p>}
              {s.organiser_status === 'approved' && s.swiggy_status === 'pending' && (
                <p className="mt-1 text-xs text-muted">You approved it. It goes live after the Swiggy team checks the food licence.</p>
              )}
              {s.organiser_status === 'pending' ? <Actions kind="stalls" item={{ ...s, status: s.organiser_status }} /> : (
                <div className="mt-2 flex gap-3 text-xs font-semibold">
                  {s.status === 'approved' && <Link to={`/board/${s.id}`} target="_blank" className="text-brand">Live board ↗</Link>}
                  <button onClick={() => decide('stalls', s.id, s.organiser_status === 'approved' ? 'reject' : 'approve')} className="text-muted underline">
                    {s.organiser_status === 'approved' ? 'Remove from event' : 'Approve instead'}
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------------- Students (registrations) ----------------
function Students() {
  const { data, error, load } = useLoad('/organiser/registrations', 10000);
  if (!data) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  return (
    <div className="space-y-3">
      <Stat value={data.count} label="Students registered for the event" />
      {data.count === 0 ? <Card><EmptyState icon="🎓" title="No registrations yet" /></Card> : (
        <Card className="divide-y divide-line px-4 md:grid md:grid-cols-2 md:gap-x-10 md:divide-y-0 md:px-6 md:py-2">
          {data.registrations.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-sm md:border-b md:border-line">
              <div className="min-w-0">
                <p className="truncate font-semibold">{r.name}</p>
                <p className="truncate text-xs text-muted">{r.email}{r.roll_no ? ` · ${r.roll_no}` : ''}{r.phone ? ` · ${r.phone}` : ''}</p>
              </div>
              <div className="shrink-0 text-right text-xs text-muted"><p>{fmtTime(r.created_at)}</p><p>{r.orders} order{r.orders === 1 ? '' : 's'}</p></div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

// ---------------- QR codes ----------------
function QrCodes() {
  const { data, error, load } = useLoad('/organiser/qr-codes');
  if (!data) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  const fileName = (c) => `qr-${c.kind}-${c.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Codes point to <b className="text-ink">{data.base}</b>. {/localhost/.test(data.base) ? <> Phones can't open localhost: run <code>npm run phone</code> on the laptop, then refresh this page.</> : <> Phones can scan these. If the link stops working, run <code>npm run phone</code> again and reprint.</>}
      </p>
      <Button variant="secondary" className="w-full print:hidden md:w-auto md:px-6" onClick={() => window.print()}>🖨 Print all</Button>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
        {data.codes.map((c) => (
          <Card key={c.url} className={`break-inside-avoid p-3 text-center ${c.kind === 'event' ? 'col-span-2 border-brand/50' : ''}`}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-brand">{c.kind === 'event' ? 'Event QR: all stalls' : 'Stall QR'}</p>
            <p className="truncate font-extrabold">{c.label}</p>
            <img src={c.image} alt={`QR code for ${c.label}`} className={`mx-auto ${c.kind === 'event' ? 'w-56' : 'w-full'}`} />
            <a href={c.url} target="_blank" rel="noreferrer" className="block truncate text-[11px] text-muted underline">{c.url.replace(/^https?:\/\//, '')}</a>
            <a href={c.image} download={fileName(c)} className="mt-2 inline-block rounded-lg border border-line px-3 py-1 text-xs font-semibold print:hidden">Download PNG</a>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---------------- Event form ----------------
function EventForm() {
  const [f, setF] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('/organiser/event').then((d) => {
      setIsNew(!d.event);
      setF(d.event || { name: '', start_date: '', end_date: '', location: '', description: '' });
    }).catch((e) => setError(e.message));
  }, []);
  if (!f) return error ? <ErrorBox>{error}</ErrorBox> : <FullPageSpinner />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true); setFields({}); setMsg(''); setError('');
    try {
      const d = await api('/organiser/event', { method: 'PUT', body: f });
      setF(d.event); setIsNew(false); setMsg('Saved ✓');
    } catch (err) { setError(err.message); setFields(err.fields || {}); }
    finally { setBusy(false); }
  }

  return (
    <Card className="p-4 md:max-w-2xl md:p-6">
      <h2 className="mb-3 text-lg font-extrabold">{isNew ? 'Create the event' : 'Edit event'}</h2>
      <form onSubmit={save} className="space-y-3" noValidate>
        <Input label="Event name" value={f.name} onChange={set('name')} error={fields.name} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Starts" type="date" value={f.start_date} onChange={set('start_date')} error={fields.start_date} />
          <Input label="Ends" type="date" value={f.end_date} onChange={set('end_date')} error={fields.end_date} />
        </div>
        <Input label="Location" value={f.location} onChange={set('location')} />
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">Description</span>
          <textarea rows={3} value={f.description} onChange={set('description')} className="w-full rounded-xl border border-line px-3 py-2 outline-none focus:border-brand" />
        </label>
        {f.slug && <p className="text-xs text-muted">Event link: <Link to={`/e/${f.slug}`} className="font-semibold text-brand">/e/{f.slug}</Link> (stays the same so printed QR codes keep working)</p>}
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" loading={busy} className="w-full">{isNew ? 'Create event' : 'Save changes'}</Button>
        {msg && <p className="text-center text-sm font-semibold text-ok">{msg}</p>}
      </form>
    </Card>
  );
}

// ---------------- S11: Connect Swiggy ----------------
function SwiggyConnect() {
  const [params] = useSearchParams();
  const { data, error, load } = useLoad('/organiser/swiggy', 3000);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  async function connect() {
    setBusy(true); setMsg('');
    try {
      const d = await api('/organiser/swiggy/connect', { method: 'POST' });
      window.location.href = d.authorize_url; // Swiggy's sign-in page (phone + OTP); it sends you back here
    } catch (e) { setMsg(e.message); setBusy(false); }
  }
  async function disconnect() {
    if (!confirm('Disconnect Swiggy? Menu import and "Order from Swiggy" will use simulated data until you connect again.')) return;
    await api('/organiser/swiggy/disconnect', { method: 'POST' }).catch((e) => setMsg(e.message));
    load();
  }

  if (!data) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  const live = data.mode === 'live';
  if (data.force_fallback) {
    return (
      <div className="space-y-3 md:max-w-2xl">
        <Card className="p-5 text-center">
          <div className="text-4xl">🗂️</div>
          <p className="mt-2 text-xl font-extrabold">Saved Swiggy data</p>
          <p className="text-sm text-muted">
            This hosted demo uses real Swiggy menus saved earlier, labelled <b>"Simulated Swiggy data"</b>.
            Menu import and "Order from Swiggy" work, but nothing talks to Swiggy live.
          </p>
        </Card>
        <p className="rounded-xl bg-surface p-3 text-xs text-muted">
          Live Swiggy (search, menus and cart through Swiggy MCP) runs on the team laptop, where the team's Swiggy account is signed in.
          It is kept off the public website so nobody can use the team's real Swiggy cart. Placing real orders is blocked in code either way.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3 md:max-w-2xl">
      {params.get('connected') && <div className="rounded-card bg-ok-soft p-3 text-sm font-semibold text-ok">Swiggy connected ✓{params.get('no_address') ? ' (but the account has no saved address: add one in the Swiggy app)' : ''}</div>}
      {params.get('error') && <ErrorBox>Swiggy sign-in failed: {params.get('error')}</ErrorBox>}
      <Card className="p-5 text-center">
        <div className="text-4xl">{live ? '🟢' : '⚪'}</div>
        <p className="mt-2 text-xl font-extrabold">{data.connected ? 'Connected' : 'Not connected'}</p>
        <p className="text-sm text-muted">
          {data.force_fallback ? 'SWIGGY_FORCE_FALLBACK=true: the app is using simulated Swiggy data.'
            : live ? 'Menu import and "Order from Swiggy" use the real Swiggy MCP.' : 'The app shows "Simulated Swiggy data" until you connect.'}
        </p>
        {data.connected && (
          <p className="mt-2 text-xs text-faint">
            Token stored on the server only · expires {new Date(data.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} (auto-refreshes)
            · delivery address {data.has_address ? 'found' : 'missing'}
          </p>
        )}
      </Card>
      <Button className="w-full" loading={busy} onClick={connect}>{data.connected ? 'Reconnect Swiggy' : 'Connect Swiggy'}</Button>
      {data.connected && <Button variant="danger" className="w-full" onClick={disconnect}>Disconnect</Button>}
      {msg && <ErrorBox>{msg}</ErrorBox>}
      <p className="rounded-xl bg-surface p-3 text-xs text-muted">
        One-time step for the team's demo Swiggy account (OAuth with phone + OTP). Students and vendors never sign in to Swiggy.
        Use a team-controlled account that has a saved delivery address. The app can only use search, menu, address lookup and cart tools;
        placing real orders is blocked in code.
      </p>
    </div>
  );
}

export default function OrganiserHome() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview';
  const goTo = (k) => setParams({ tab: k });
  const { data: overview } = useLoad('/organiser/overview', 10000);
  const badge = overview ? overview.pendingStalls + overview.pendingSocieties : 0;

  return (
    <AppShell title="Organiser" width="wide">
      <div className="sticky top-[57px] z-10 border-b border-line bg-white print:hidden md:rounded-t-card">
        <div className="flex gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] md:px-6 md:py-3">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => goTo(k)}
              ref={(el) => { if (el && tab === k) el.scrollIntoView({ inline: 'center', block: 'nearest' }); }}
              className={`relative shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-ink text-white' : 'text-muted hover:bg-surface'}`}>
              {label}
              {k === 'approvals' && badge > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 text-[11px] text-white">{badge}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="p-4 pb-10 md:p-8">
        {tab === 'overview' && <Overview goTo={goTo} />}
        {tab === 'approvals' && <Approvals />}
        {tab === 'students' && <Students />}
        {tab === 'qr' && <QrCodes />}
        {tab === 'event' && <EventForm />}
        {tab === 'plan' && <OrganiserPlan />}
        {tab === 'swiggy' && <SwiggyConnect />}
      </div>
    </AppShell>
  );
}
