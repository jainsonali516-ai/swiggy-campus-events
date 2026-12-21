// S9 (part 1): Vendor onboarding at /vendor/setup
//   Step 1: register a society (NEW-1), or continue as an outside vendor
//   Step 2: stall details, optionally linked to an APPROVED society
// The new stall is "pending" until BOTH the organiser (stall space) and the Swiggy team
// (food licence check) approve it. Then students can see it.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import AppShell from '../components/AppShell.jsx';
import { Button, Card, Chip, ErrorBox, FullPageSpinner, Input } from '../components/ui.jsx';

const TONE = { approved: 'green', pending: 'orange', rejected: 'red' };

function SocietyForm({ onCreated, onCancel }) {
  const { user } = useAuth();
  const [f, setF] = useState({ name: '', college: 'Riverside College of Engineering', contact_name: user.name, contact_email: user.email, phone: '', description: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setFields({});
    try {
      const d = await api('/vendor/societies', { method: 'POST', body: f });
      onCreated(d.society);
    } catch (err) { setError(err.message); setFields(err.fields || {}); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
      <Input label="Society / club name" placeholder="e.g. Dance Club, Rotaract" value={f.name} onChange={set('name')} error={fields.name} />
      <Input label="College" value={f.college} onChange={set('college')} error={fields.college} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Contact person" value={f.contact_name} onChange={set('contact_name')} error={fields.contact_name} />
        <Input label="Phone" inputMode="tel" placeholder="98xxxxxxxx" value={f.phone} onChange={set('phone')} error={fields.phone} />
      </div>
      <Input label="Contact email" type="email" value={f.contact_email} onChange={set('contact_email')} error={fields.contact_email} />
      <label className="block">
        <span className="mb-1 block text-sm font-semibold">Short description</span>
        <textarea rows={2} value={f.description} onChange={set('description')} maxLength={300}
          className="w-full rounded-xl border border-line px-3 py-2 outline-none focus:border-brand" placeholder="What does your society do?" />
      </label>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={busy}>Submit society</Button>
      </div>
      <p className="text-xs text-muted">The organiser reviews new societies. You can link your stall to it once it's approved.</p>
    </form>
  );
}

export default function VendorSetup() {
  const navigate = useNavigate();
  const [societies, setSocieties] = useState(null);
  const [showSocietyForm, setShowSocietyForm] = useState(false);
  const [stall, setStall] = useState({ name: '', tag: '', description: '', fssai_no: '', society_id: '' });
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api('/vendor/societies').then((d) => setSocieties(d.societies)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function createStall(e) {
    e.preventDefault();
    setBusy(true); setError(''); setFields({});
    try {
      const d = await api('/vendor/stalls', { method: 'POST', body: { ...stall, society_id: stall.society_id || null } });
      navigate(`/vendor/menu/${d.stall.id}?new=1`, { replace: true });
    } catch (err) { setError(err.message); setFields(err.fields || {}); }
    finally { setBusy(false); }
  }

  if (!societies) return <AppShell title="Set up your stall" width="medium"><FullPageSpinner /></AppShell>;
  const approved = societies.filter((s) => s.status === 'approved');

  return (
    <AppShell title="Set up your stall" width="medium">
      <div className="space-y-4 p-4 pb-10 md:p-8">
        <Link to="/vendor" className="text-sm font-semibold text-muted">← Dashboard</Link>
        <div>
          <h1 className="text-2xl font-extrabold">Set up your stall</h1>
          <p className="text-sm text-muted">Two quick steps, then add your menu (you can import one from Swiggy).</p>
        </div>

        {/* Step 1: society */}
        <Card className="p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-brand">Step 1 · optional</p>
          <h2 className="text-lg font-extrabold">Are you running this stall for a college society?</h2>
          {societies.length > 0 && (
            <ul className="mt-3 space-y-2">
              {societies.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-sm">
                  <span className="font-semibold">{s.name}</span>
                  <Chip tone={TONE[s.status]}>{s.status === 'pending' ? 'Waiting for approval' : s.status}</Chip>
                </li>
              ))}
            </ul>
          )}
          {showSocietyForm ? (
            <SocietyForm onCancel={() => setShowSocietyForm(false)} onCreated={() => { setShowSocietyForm(false); load(); }} />
          ) : (
            <Button variant="secondary" className="mt-3 w-full" onClick={() => setShowSocietyForm(true)}>+ Register a society</Button>
          )}
          <p className="mt-2 text-xs text-muted">Not a society? Skip this step and choose "Outside vendor" below.</p>
        </Card>

        {/* Step 2: stall */}
        <Card className="p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-brand">Step 2</p>
          <h2 className="text-lg font-extrabold">Stall details</h2>
          <form onSubmit={createStall} className="mt-3 space-y-3" noValidate>
            <Input label="Stall name" placeholder="e.g. Momo Hut" value={stall.name} onChange={(e) => setStall({ ...stall, name: e.target.value })} error={fields.name} />
            <Input label="Type of food" placeholder="e.g. Momos, Chaat, Biryani" value={stall.tag} onChange={(e) => setStall({ ...stall, tag: e.target.value })} error={fields.tag} />
            <Input label="One-line description (optional)" value={stall.description} onChange={(e) => setStall({ ...stall, description: e.target.value })} />
            <Input label="FSSAI food licence number" inputMode="numeric" placeholder="14 digits" maxLength={14} value={stall.fssai_no}
              onChange={(e) => setStall({ ...stall, fssai_no: e.target.value.replace(/\D/g, '') })} error={fields.fssai_no} />
            <label className="block">
              <span className="mb-1 block text-sm font-semibold">Run by</span>
              <select value={stall.society_id} onChange={(e) => setStall({ ...stall, society_id: e.target.value })}
                className={`w-full rounded-xl border bg-white px-3 py-3 ${fields.society_id ? 'border-nonveg' : 'border-line'}`}>
                <option value="">Outside vendor</option>
                {approved.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                {societies.filter((s) => s.status === 'pending').map((s) => <option key={s.id} value={s.id} disabled>{s.name} (waiting for approval)</option>)}
              </select>
              {fields.society_id && <span className="mt-1 block text-sm text-nonveg">{fields.society_id}</span>}
            </label>
            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" loading={busy} className="w-full">Create stall & add menu</Button>
            <p className="text-xs text-muted">Your stall stays hidden from students until two approvals: the organiser gives you a space, and the Swiggy team checks your food licence.</p>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
