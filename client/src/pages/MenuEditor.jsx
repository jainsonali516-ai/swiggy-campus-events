// S9 (part 2): Menu editor at /vendor/menu/:stallId
//   - Import menu template from Swiggy (items arrive as drafts)
//   - Drafts: edit name / veg / category, set YOUR price, delete, then "Publish"
//   - Published items: edit price, delete
//   - Add an item manually (always works, even without Swiggy)
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import AppShell from '../components/AppShell.jsx';
import SwiggyImport from '../components/SwiggyImport.jsx';
import { Button, Card, Chip, ErrorBox, FullPageSpinner, Input } from '../components/ui.jsx';
import { VegDot } from '../components/food.jsx';

// One editable menu row. Saves when you leave a field (on blur).
function ItemRow({ item, highlight, onSaved, onDeleted }) {
  const [f, setF] = useState({ name: item.name, category: item.category, price: item.price || '', is_veg: Boolean(item.is_veg) });
  const [state, setState] = useState(''); // '', 'saving', 'saved', or an error message

  async function save(next = f) {
    const changed = next.name !== item.name || next.category !== item.category || Number(next.price || 0) !== item.price || next.is_veg !== Boolean(item.is_veg);
    if (!changed) return;
    setState('saving');
    try {
      const d = await api(`/vendor/items/${item.id}`, { method: 'PATCH', body: { ...next, price: Number(next.price || 0) } });
      setState('saved'); onSaved(d.item);
      setTimeout(() => setState(''), 1500);
    } catch (e) { setState(e.fields?.price || e.fields?.name || e.message); }
  }

  async function remove() {
    if (!confirm(`Delete "${item.name}"?`)) return;
    await api(`/vendor/items/${item.id}`, { method: 'DELETE' }).then(() => onDeleted(item.id)).catch((e) => setState(e.message));
  }

  const needsPrice = item.is_draft && !(Number(f.price) >= 1);
  return (
    <li className={`py-3 ${highlight && needsPrice ? 'rounded-xl bg-nonveg/5 px-2' : ''}`}>
      <div className="flex items-center gap-2">
        <button title="Tap to switch veg / non-veg" onClick={() => { const n = { ...f, is_veg: !f.is_veg }; setF(n); save(n); }}>
          <VegDot veg={f.is_veg} />
        </button>
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} onBlur={() => save()}
          className="min-w-0 flex-1 rounded-lg border border-transparent px-1 py-1 font-semibold hover:border-line focus:border-brand focus:outline-none" />
        <button onClick={remove} className="px-1 text-faint hover:text-nonveg" aria-label={`Delete ${item.name}`}>🗑</button>
      </div>
      <div className="mt-1 flex items-center gap-2 pl-6">
        <input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} onBlur={() => save()}
          className="w-28 min-w-0 rounded-lg border border-line px-2 py-1 text-xs text-muted focus:border-brand focus:outline-none" aria-label="Category" />
        <span className={`flex items-center rounded-lg border px-2 ${needsPrice ? 'border-nonveg' : 'border-line'} focus-within:border-brand`}>
          <span className="text-sm text-muted">₹</span>
          <input value={f.price} inputMode="numeric" placeholder="Your price" onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} onBlur={() => save()}
            className="w-20 py-1 pl-1 text-sm font-bold outline-none" aria-label="Price" />
        </span>
        {item.swiggy_ref_price && item.is_draft ? <span className="text-xs text-faint">Swiggy ₹{item.swiggy_ref_price}</span> : null}
        <span className="ml-auto text-xs">
          {state === 'saving' && <span className="text-faint">Saving…</span>}
          {state === 'saved' && <span className="text-ok">Saved ✓</span>}
          {state && !['saving', 'saved'].includes(state) && <span className="text-nonveg">{state}</span>}
        </span>
      </div>
    </li>
  );
}

function AddItemForm({ stallId, onAdded }) {
  const empty = { name: '', category: '', price: '', is_veg: true };
  const [f, setF] = useState(empty);
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setFields({});
    try {
      const d = await api(`/vendor/stalls/${stallId}/items`, { method: 'POST', body: { ...f, price: Number(f.price) } });
      onAdded(d.item); setF(empty);
    } catch (err) { setFields(err.fields || { name: err.message }); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <Input label="Item name" placeholder="e.g. Veg Steamed Momos" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={fields.name} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Price (₹)" inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} error={fields.price} />
        <Input label="Category" placeholder="e.g. Momos" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map((veg) => (
          <button type="button" key={String(veg)} onClick={() => setF({ ...f, is_veg: veg })}
            className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-sm font-semibold ${f.is_veg === veg ? 'border-ink bg-ink text-white' : 'border-line'}`}>
            <VegDot veg={veg} size={12} />{veg ? 'Veg' : 'Non-veg'}
          </button>
        ))}
      </div>
      <Button type="submit" variant="secondary" loading={busy} className="w-full">+ Add item</Button>
    </form>
  );
}

export default function MenuEditor() {
  const { stallId } = useParams();
  const [params] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(params.get('new') ? 'Stall created! It is waiting for organiser approval. Now add your menu.' : '');
  const [showImport, setShowImport] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(() => {
    api(`/vendor/stalls/${stallId}/menu`).then((d) => { setData(d); setShowImport((s) => s || d.items.length === 0); }).catch((e) => setError(e.message));
  }, [stallId]);
  useEffect(() => { load(); }, [load]);

  const replace = (item) => setData((d) => ({ ...d, items: d.items.map((i) => (i.id === item.id ? item : i)) }));
  const removeItem = (id) => setData((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }));

  async function publish() {
    setPublishing(true); setPublishError('');
    try {
      const d = await api(`/vendor/stalls/${stallId}/publish`, { method: 'POST' });
      setMessage(`Published ${d.published} item${d.published > 1 ? 's' : ''}. ${data.stall.status === 'approved' ? 'Students can see them now.' : 'Students will see them once the organiser approves your stall.'}`);
      load();
    } catch (e) { setPublishError(e.message); }
    finally { setPublishing(false); }
  }

  if (!data && error) return <AppShell title="Menu" width="wide"><div className="p-4 md:p-8"><ErrorBox onRetry={load}>{error}</ErrorBox></div></AppShell>;
  if (!data) return <AppShell title="Menu" width="wide"><FullPageSpinner /></AppShell>;

  const drafts = data.items.filter((i) => i.is_draft);
  const published = data.items.filter((i) => !i.is_draft);

  return (
    <AppShell title="Menu" width="wide">
      <div className="space-y-4 p-4 pb-12 md:p-8">
        <Link to="/vendor" className="text-sm font-semibold text-muted">← Dashboard</Link>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold md:text-3xl">{data.stall.name}</h1>
            <p className="text-sm text-muted">Menu · {published.length} published{drafts.length ? ` · ${drafts.length} draft${drafts.length > 1 ? 's' : ''}` : ''}</p>
          </div>
          <Chip tone={data.stall.status === 'approved' ? 'green' : data.stall.status === 'pending' ? 'orange' : 'red'}>
            {data.stall.status === 'approved' ? 'Live' : data.stall.status === 'pending' ? 'Pending approval' : 'Rejected'}
          </Chip>
        </div>
        {message && <div className="rounded-card bg-ok-soft p-3 text-sm font-semibold text-ok">{message}</div>}

        <div className="space-y-4 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:gap-6 md:space-y-0">
        <div className="min-w-0 space-y-4">
        {/* Swiggy import */}
        <Card className="p-4">
          <button onClick={() => setShowImport(!showImport)} className="flex w-full items-center justify-between text-left">
            <span>
              <span className="block text-lg font-extrabold">⚡ Import menu template from Swiggy</span>
              <span className="block text-sm text-muted">Start from a real Swiggy menu instead of typing every item.</span>
            </span>
            <span className="text-xl text-muted">{showImport ? '−' : '+'}</span>
          </button>
          {showImport && (
            <div className="mt-4">
              <SwiggyImport stallId={stallId} onImported={(n) => { setMessage(`Imported ${n} item${n > 1 ? 's' : ''} as drafts. Set your own prices below, then publish.`); setShowImport(false); load(); }} />
            </div>
          )}
        </Card>

        {/* Drafts */}
        {drafts.length > 0 && (
          <Card className="border-brand/40 p-4">
            <h2 className="text-lg font-extrabold">Drafts ({drafts.length})</h2>
            <p className="text-sm text-muted">Imported from Swiggy. Set <b>your own price</b> for each (Swiggy's price is just a hint), fix names, delete what you don't sell.</p>
            <ul className="mt-2 divide-y divide-line">
              {drafts.map((i) => <ItemRow key={i.id} item={i} highlight={Boolean(publishError)} onSaved={replace} onDeleted={removeItem} />)}
            </ul>
            {publishError && <div className="mt-2"><ErrorBox>{publishError}</ErrorBox></div>}
            <Button className="mt-3 w-full" loading={publishing} onClick={publish}>Publish {drafts.length} item{drafts.length > 1 ? 's' : ''}</Button>
          </Card>
        )}

        {/* Published */}
        <Card className="p-4">
          <h2 className="text-lg font-extrabold">Published menu ({published.length})</h2>
          {published.length === 0
            ? <p className="mt-1 text-sm text-muted">Nothing published yet.</p>
            : <ul className="mt-2 divide-y divide-line">{published.map((i) => <ItemRow key={i.id} item={i} onSaved={replace} onDeleted={removeItem} />)}</ul>}
          <p className="mt-2 text-xs text-faint">Sold-out switches are on the dashboard's "Menu & stock" tab.</p>
        </Card>

        </div>

        {/* Manual add */}
        <Card className="p-4 md:sticky md:top-24">
          <h2 className="mb-3 text-lg font-extrabold">Add an item manually</h2>
          <AddItemForm stallId={stallId} onAdded={(item) => setData((d) => ({ ...d, items: [...d.items, item] }))} />
        </Card>
        </div>
      </div>
    </AppShell>
  );
}
