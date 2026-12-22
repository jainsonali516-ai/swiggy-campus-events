// Event planning and vendor finding.
//   OrganiserPlan: the organiser picks the event type and the stalls needed, sees what's missing,
//                  where to find vendors, searches Swiggy, and can ask the Swiggy team for help.
//   PartnerVendorRequests: the Swiggy team sees those requests and suggests restaurant partners.
// Suggestions are only leads: the app never contacts a restaurant.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { Button, Card, Chip, EmptyState, ErrorBox, FullPageSpinner, Input } from './ui.jsx';

const LEAD_TONE = { suggested: 'orange', shortlisted: 'green', contacted: 'green', confirmed: 'green', dismissed: 'grey' };
const LEAD_WORD = { suggested: 'Suggested by Swiggy', shortlisted: 'Shortlisted', contacted: 'Contacted', confirmed: 'Confirmed by organiser ✅', dismissed: 'Not needed' };

// Swiggy restaurant search for one stall type, with a button on each result
export function SwiggyFinder({ path, category, label, onPick, pickLabel, picked = [] }) {
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  useEffect(() => {
    setR(null); setError('');
    api(`${path}?category=${category}`).then(setR).catch((e) => setError(e.message));
  }, [path, category]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!r) return <p className="py-3 text-center text-sm text-muted">Searching Swiggy for {label.toLowerCase()}…</p>;
  return (
    <div className="mt-2 rounded-xl border border-line bg-surface p-3" data-testid="swiggy-finder">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">On Swiggy: {label}</p>
      {r.simulated && <p className="mt-1 rounded-lg bg-[#fff6d6] px-2 py-1 text-xs font-semibold text-[#8a6400]">⚠ {r.notice}</p>}
      {r.restaurants.length === 0 && <p className="mt-2 text-sm text-muted">No restaurants found for this stall type.</p>}
      <ul className="mt-2 space-y-2">
        {r.restaurants.map((x) => {
          const done = picked.includes(x.id);
          const detail = [x.cuisines?.slice(0, 3).join(', '), x.area, x.rating ? `★ ${x.rating} on Swiggy` : '', x.cost_for_two].filter(Boolean).join(' · ');
          return (
            <li key={x.id} className="flex items-center justify-between gap-3 rounded-lg bg-white p-2.5 text-sm">
              <div className="min-w-0"><p className="font-semibold">{x.name}</p><p className="text-xs text-muted">{detail}</p></div>
              <Button variant={done ? 'secondary' : 'primary'} className="!px-3 !py-1.5 shrink-0 text-xs" disabled={done} loading={busyId === x.id}
                onClick={async () => { setBusyId(x.id); try { await onPick({ category, name: x.name, detail, restaurant_id: x.id }); } finally { setBusyId(null); } }}>
                {done ? '✓ Added' : pickLabel}
              </Button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-faint">Found with Swiggy's read-only restaurant search. Being on Swiggy does not mean the restaurant has agreed to come.</p>
    </div>
  );
}

function LeadList({ leads, cats, onStatus, stalls, onLink }) {
  if (!leads.length) return <p className="text-sm text-muted">No vendors yet. Search Swiggy above, or ask the Swiggy team for help.</p>;
  return (
    <ul className="space-y-2">
      {leads.map((l) => (
        <li key={l.id} className={`rounded-xl border border-line p-3 text-sm ${l.status === 'dismissed' ? 'opacity-50' : ''}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold">{cats[l.category]?.icon} {l.name}</p>
              <p className="text-xs text-muted">{cats[l.category]?.label}{l.detail ? ` · ${l.detail}` : ''}</p>
              {l.note && <p className="mt-1 text-xs">💬 {l.source === 'swiggy' ? 'Swiggy team' : 'Note'}: "{l.note}"</p>}
            </div>
            <Chip tone={LEAD_TONE[l.status]}>{LEAD_WORD[l.status]}</Chip>
          </div>
          {l.status === 'confirmed' && (
            <p className="mt-1 text-xs text-ok">
              {l.stall_id ? <>Stall in the app: <b>{l.stall_name}</b> ({l.stall_status === 'approved' ? 'live' : 'waiting for approval'}). Counted under {cats[l.category]?.label}.</>
                : <>Counted under {cats[l.category]?.label} as a confirmed vendor (stall not set up in the app yet).</>}
            </p>
          )}
          {onStatus && l.status === 'confirmed' && onLink && (
            <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="link-stall">
              <label className="flex w-full flex-col gap-1 text-xs text-muted sm:w-auto sm:flex-row sm:items-center sm:gap-2">Their stall in the app:
                <select value={l.stall_id || ''} onChange={(e) => onLink(l.id, e.target.value || null)}
                  className="rounded-lg border border-line bg-white px-2 py-1 text-xs font-semibold text-ink">
                  <option value="">Not set up yet</option>
                  {stalls.map((s) => <option key={s.id} value={s.id}>{s.name}{s.status === 'pending' ? ' (waiting for approval)' : ''}</option>)}
                </select>
              </label>
              <button className="text-xs text-muted underline" onClick={() => onStatus(l.id, 'contacted')}>Undo confirm</button>
            </div>
          )}
          {onStatus && l.status !== 'dismissed' && l.status !== 'confirmed' && (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button className="!bg-ok !px-3 !py-1.5 text-xs" onClick={() => onStatus(l.id, 'confirmed')}>✅ Confirm vendor</Button>
              {l.status === 'suggested' && <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => onStatus(l.id, 'shortlisted')}>Shortlist</Button>}
              {l.status !== 'contacted' && <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => onStatus(l.id, 'contacted')}>Mark contacted</Button>}
              <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => onStatus(l.id, 'dismissed')}>Not needed</Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

// ---------------- Organiser: Plan & vendors ----------------
export function OrganiserPlan() {
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [finding, setFinding] = useState(null);
  const [copied, setCopied] = useState(false);

  const apply = useCallback((x) => { setD((old) => ({ ...old, ...x })); setForm({ event_type: x.plan.event_type, footfall: x.plan.footfall ?? '', budget: x.plan.budget ?? '', wants_sponsors: Boolean(x.plan.wants_sponsors), notes: x.plan.notes || '', needs: { ...x.plan.needs } }); }, []);
  useEffect(() => { api('/organiser/plan').then(apply).catch((e) => setError(e.message)); }, [apply]);
  if (!d || !form) return error ? <ErrorBox>{error}</ErrorBox> : <FullPageSpinner />;

  const cats = Object.fromEntries(d.categories.map((c) => [c.key, c]));
  const type = d.event_types.find((t) => t.key === form.event_type);
  const dirty = JSON.stringify({ t: form.event_type, f: String(form.footfall ?? ''), b: String(form.budget ?? ''), s: form.wants_sponsors, n: form.notes, x: form.needs })
    !== JSON.stringify({ t: d.plan.event_type, f: String(d.plan.footfall ?? ''), b: String(d.plan.budget ?? ''), s: Boolean(d.plan.wants_sponsors), n: d.plan.notes || '', x: d.plan.needs });
  const setNeed = (k, n) => setForm({ ...form, needs: { ...form.needs, [k]: Math.max(0, Math.min(20, n)) } });
  const pickType = (t) => {
    const empty = !Object.values(form.needs).some((n) => n > 0);
    setForm({ ...form, event_type: t.key, needs: empty || window.confirm(`Use the suggested stall mix for a ${t.label.toLowerCase()}? This replaces your current stall list.`) ? { ...t.mix } : form.needs });
  };
  const run = async (key, fn) => { setBusy(key); setError(''); setMsg(''); try { await fn(); } catch (e) { setError(e.message); setFields(e.fields || {}); } finally { setBusy(''); } };
  const save = () => run('save', async () => { setFields({}); apply(await api('/organiser/plan', { method: 'PUT', body: form })); setMsg('Plan saved ✓'); });
  const send = () => run('send', async () => { apply(await api('/organiser/plan/send', { method: 'POST' })); setMsg('Sent to the Swiggy team ✓'); });
  const pick = async (lead) => { const x = await api('/organiser/leads', { method: 'POST', body: lead }); apply(x); };
  const setStatus = (id, status) => run('lead', async () => apply(await api(`/organiser/leads/${id}`, { method: 'PATCH', body: { status } })));
  const linkStall = (id, stallId) => run('lead', async () => apply(await api(`/organiser/leads/${id}/stall`, { method: 'PATCH', body: { stall_id: stallId ? Number(stallId) : null } })));
  const signupLink = `${window.location.origin}/login?mode=signup&role=vendor`;
  const shown = d.categories.filter((c) => (form.needs[c.key] || 0) > 0 || d.have[c.key] > 0);
  const others = d.categories.filter((c) => !shown.includes(c));
  const gapKeys = d.gaps.map((g) => g.key);
  const swiggyLeads = d.leads.filter((l) => l.source === 'swiggy');
  const myLeads = d.leads.filter((l) => l.source === 'organiser');

  return (
    <div className="space-y-4 md:max-w-3xl">
      {/* 1. Event type */}
      <Card className="p-4 md:p-6">
        <h2 className="text-lg font-extrabold">1. What kind of event is {d.event.name}?</h2>
        <p className="text-sm text-muted">Pick one. We suggest a starting mix of food stalls for it, which you can change.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          {d.event_types.map((t) => (
            <button key={t.key} type="button" onClick={() => pickType(t)}
              className={`rounded-xl border p-3 text-left text-sm ${form.event_type === t.key ? 'border-brand bg-brand-soft font-bold' : 'border-line bg-white font-semibold'}`}>
              <span className="text-xl">{t.icon}</span><span className="mt-1 block">{t.label}</span>
            </button>
          ))}
        </div>
        {fields.event_type && <p className="mt-1 text-sm text-nonveg">{fields.event_type}</p>}
        <div className="mt-3 grid gap-3 md:grid-cols-[180px_180px_1fr]">
          <Input label="Expected people" type="number" inputMode="numeric" placeholder="e.g. 800" value={form.footfall} error={fields.footfall}
            onChange={(e) => setForm({ ...form, footfall: e.target.value })} />
          <Input label="Budget in ₹ (optional)" type="number" inputMode="numeric" placeholder="e.g. 30000" value={form.budget} error={fields.budget}
            onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          <Input label="Notes for vendors (optional)" placeholder="e.g. evening shows, food area near the parking lot" value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm" data-testid="wants-sponsors">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand" checked={form.wants_sponsors}
            onChange={(e) => setForm({ ...form, wants_sponsors: e.target.checked })} />
          <span><b>We're also looking for sponsors</b><span className="block text-xs text-muted">The Swiggy team sees this with your request and can suggest restaurant and café brands that may sponsor the event.</span></span>
        </label>
      </Card>

      {/* 2. Stalls needed */}
      <Card className="p-4 md:p-6">
        <h2 className="text-lg font-extrabold">2. Which food stalls do you need?</h2>
        <p className="text-sm text-muted">"Have" counts stalls already live or waiting for approval at your event, plus vendors you have confirmed.{type && type.key !== 'other' ? ` Starting mix for a ${type.label.toLowerCase()}: change it as you like.` : ''}</p>
        <ul className="mt-3 divide-y divide-line" data-testid="plan-needs">
          {shown.map((c) => {
            const need = form.needs[c.key] || 0, have = d.have[c.key];
            const missing = Math.max(0, need - have);
            return (
              <li key={c.key} className="py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{c.icon} {c.label}</p>
                    <p className="text-xs text-muted">Have {have} · {missing ? <b className="text-nonveg">{missing} more needed</b> : need ? <span className="text-ok">✓ covered</span> : 'not needed'}</p>
                    {have > 0 && (() => {
                      const x = d.have_detail?.[c.key] || {};
                      const parts = [x.approved && `${x.approved} live`, x.pending && `${x.pending} waiting for approval`, x.confirmed && `${x.confirmed} confirmed vendor${x.confirmed > 1 ? 's' : ''} (stall not set up yet)`].filter(Boolean);
                      return <p className="text-[11px] text-faint" data-testid={`have-${c.key}`}>{parts.join(' · ')}</p>;
                    })()}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {gapKeys.includes(c.key) && !dirty && (
                      <Button variant="secondary" className="!px-2.5 !py-1.5 text-xs" onClick={() => setFinding(finding === c.key ? null : c.key)}>
                        {finding === c.key ? 'Close' : '🔍 Find on Swiggy'}
                      </Button>
                    )}
                    <div className="flex items-center rounded-lg border border-line">
                      <button type="button" aria-label={`Fewer ${c.label}`} className="px-2.5 py-1 text-lg font-bold text-brand" onClick={() => setNeed(c.key, need - 1)}>−</button>
                      <span className="w-6 text-center font-bold">{need}</span>
                      <button type="button" aria-label={`More ${c.label}`} className="px-2.5 py-1 text-lg font-bold text-brand" onClick={() => setNeed(c.key, need + 1)}>＋</button>
                    </div>
                  </div>
                </div>
                {finding === c.key && (
                  <SwiggyFinder path="/organiser/plan/find" category={c.key} label={c.label} pickLabel="Shortlist" onPick={pick}
                    picked={d.leads.filter((l) => l.category === c.key && l.restaurant_id).map((l) => l.restaurant_id)} />
                )}
              </li>
            );
          })}
        </ul>
        {others.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {others.map((c) => <button key={c.key} type="button" onClick={() => setNeed(c.key, 1)} className="rounded-full border border-dashed border-line px-3 py-1 text-xs font-semibold text-muted">＋ {c.icon} {c.label}</button>)}
          </div>
        )}
        {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}
        <div className="mt-4 flex items-center gap-3">
          <Button onClick={save} loading={busy === 'save'} disabled={!dirty}>Save plan</Button>
          {msg && <span className="text-sm font-semibold text-ok">{msg}</span>}
          {dirty && <span className="text-xs text-muted">Save to update what's missing</span>}
        </div>
      </Card>

      {/* 3. Where to find vendors */}
      <Card className="p-4 md:p-6">
        <h2 className="text-lg font-extrabold">3. Where to find vendors</h2>
        {d.gaps.length > 0
          ? <p className="text-sm">Still missing: {d.gaps.map((g) => <b key={g.key} className="mr-2 inline-block">{cats[g.key].icon} {g.missing} × {g.label}</b>)}</p>
          : <p className="text-sm text-ok">✓ Every stall in your plan is covered.</p>}
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="font-bold">🎓 College societies & clubs</p>
            <p className="mt-1 text-muted">Clubs often run a stall to raise funds. Share the sign-up link in club groups.</p>
          </div>
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="font-bold">🧑‍🍳 Local vendors & canteen</p>
            <p className="mt-1 text-muted">Food sellers near the college, or your canteen. They sign up as a stall owner and you approve them.</p>
          </div>
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="font-bold">🟠 Restaurants on Swiggy</p>
            <p className="mt-1 text-muted">Use "Find on Swiggy" next to a missing stall, or ask the Swiggy team to suggest restaurants for you.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-sm">
          <span className="min-w-0 flex-1 truncate font-mono text-xs">{signupLink}</span>
          <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={async () => { try { await navigator.clipboard.writeText(signupLink); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Copy this link:', signupLink); } }}>
            {copied ? '✓ Copied' : 'Copy vendor sign-up link'}
          </Button>
        </div>

        <div className="mt-4 rounded-xl border border-brand/30 bg-brand-soft p-3 text-sm" data-testid="ask-swiggy">
          <p className="font-bold">🤝 Ask the Swiggy team to find vendors</p>
          {d.plan.status === 'sent' ? (
            <p className="mt-1">Sent ✓ The Swiggy team can see your plan and what's missing.{swiggyLeads.length ? ` They have suggested ${swiggyLeads.length} vendor${swiggyLeads.length > 1 ? 's' : ''}: see below.` : ' Their suggestions will appear below.'}</p>
          ) : (
            <>
              <p className="mt-1 text-muted">Swiggy's partnerships team sees your event type, people expected, budget, whether you want sponsors and the missing stalls, and suggests restaurant partners near the college.</p>
              <Button className="mt-2" onClick={send} loading={busy === 'send'} disabled={dirty || !d.gaps.length}>Send request to Swiggy</Button>
              {dirty && <p className="mt-1 text-xs text-muted">Save the plan first.</p>}
            </>
          )}
        </div>
      </Card>

      {/* Vendor list */}
      <Card className="p-4 md:p-6" data-testid="vendor-leads">
        <h2 className="text-lg font-extrabold">Your vendor list</h2>
        <p className="mb-3 text-xs text-muted">Contact these vendors yourself and share the sign-up link. This prototype does not message anyone.</p>
        {swiggyLeads.length > 0 && <><p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Suggested by the Swiggy team</p><LeadList leads={swiggyLeads} cats={cats} onStatus={setStatus} stalls={d.stalls || []} onLink={linkStall} /><div className="h-4" /></>}
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Your shortlist</p>
        <LeadList leads={myLeads} cats={cats} onStatus={setStatus} stalls={d.stalls || []} onLink={linkStall} />
      </Card>
    </div>
  );
}

// ---------------- Swiggy team: vendor requests ----------------
export function PartnerVendorRequests() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // `${eventId}:${category}`
  const [manual, setManual] = useState({});
  const load = useCallback(() => api('/partner/vendor-requests').then(setD).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (!d) return error ? <ErrorBox onRetry={load}>{error}</ErrorBox> : <FullPageSpinner />;
  if (!d.requests.length) return <Card><EmptyState icon="🤝" title="No vendor requests yet">When an organiser asks for help finding vendors, their plan shows up here.</EmptyState></Card>;
  const cats = Object.fromEntries(d.categories.map((c) => [c.key, c]));

  const suggest = async (eventId, lead) => { await api(`/partner/vendor-requests/${eventId}/leads`, { method: 'POST', body: lead }); await load(); };

  return (
    <div className="space-y-4">
      {d.requests.map((r) => {
        const ours = r.leads.filter((l) => l.source === 'swiggy');
        const m = manual[r.event.id] || { category: r.gaps[0]?.key || 'snacks', name: '', note: '' };
        const setM = (x) => setManual({ ...manual, [r.event.id]: { ...m, ...x } });
        return (
          <Card key={r.event.id} className="p-4 md:p-6" data-testid="vendor-request">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold">{r.event.name}</h2>
                <p className="text-sm text-muted">{r.type_label}{r.plan.footfall ? ` · about ${r.plan.footfall} people` : ''}{r.plan.budget != null ? ` · budget ₹${Number(r.plan.budget).toLocaleString('en-IN')}` : ''} · {r.event.start_date} to {r.event.end_date}{r.event.location ? ` · ${r.event.location}` : ''}</p>
                {r.plan.wants_sponsors ? <p className="mt-1 inline-block rounded-md bg-[#fff6d6] px-2 py-0.5 text-xs font-bold text-[#8a6400]" data-testid="wants-sponsors-chip">🤝 Also looking for sponsors</p> : null}
                {r.plan.notes && <p className="mt-1 text-sm">💬 "{r.plan.notes}"</p>}
              </div>
              <Chip tone={ours.length ? 'green' : 'orange'}>{ours.length ? `${ours.length} suggested` : 'Needs your help'}</Chip>
            </div>

            <p className="mt-3 text-xs font-bold uppercase tracking-wide text-muted">Missing stalls</p>
            {r.gaps.length === 0 && <p className="text-sm text-ok">✓ All stalls covered now.</p>}
            <ul className="divide-y divide-line">
              {r.gaps.map((g) => {
                const key = `${r.event.id}:${g.key}`;
                return (
                  <li key={g.key} className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm"><b>{cats[g.key].icon} {g.label}</b> <span className="text-muted">· need {g.need}, have {g.have}</span></p>
                      <Button variant="secondary" className="!px-2.5 !py-1.5 text-xs" onClick={() => setOpen(open === key ? null : key)}>{open === key ? 'Close' : '🔍 Find on Swiggy'}</Button>
                    </div>
                    {open === key && (
                      <SwiggyFinder path="/partner/vendor-requests/find" category={g.key} label={g.label} pickLabel="Suggest"
                        onPick={(lead) => suggest(r.event.id, lead)}
                        picked={r.leads.filter((l) => l.category === g.key && l.restaurant_id).map((l) => l.restaurant_id)} />
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Suggest a vendor the team knows, without a Swiggy search */}
            <form className="mt-3 rounded-xl bg-surface p-3" onSubmit={async (e) => { e.preventDefault(); try { setError(''); await suggest(r.event.id, m); setM({ name: '', note: '' }); } catch (err) { setError(err.message); } }}>
              <p className="text-sm font-bold">Suggest another vendor</p>
              <div className="mt-2 grid gap-2 md:grid-cols-[180px_1fr_1fr_auto] md:items-end">
                <label className="block text-sm"><span className="mb-1 block font-semibold">Stall type</span>
                  <select value={m.category} onChange={(e) => setM({ category: e.target.value })} className="w-full rounded-xl border border-line bg-white px-3 py-2.5">
                    {d.categories.map((c) => <option key={c.key} value={c.key}>{c.icon} {c.label}</option>)}
                  </select>
                </label>
                <Input label="Vendor name" value={m.name} onChange={(e) => setM({ name: e.target.value })} placeholder="e.g. a Swiggy partner you know" />
                <Input label="Note for organiser" value={m.note} onChange={(e) => setM({ note: e.target.value })} placeholder="e.g. did 3 college fests" />
                <Button type="submit">Suggest</Button>
              </div>
            </form>
            {error && <div className="mt-2"><ErrorBox>{error}</ErrorBox></div>}

            {r.leads.length > 0 && (
              <div className="mt-4">
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Vendors on this event's list</p>
                <LeadList leads={r.leads} cats={cats} />
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
