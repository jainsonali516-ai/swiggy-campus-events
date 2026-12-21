// "Import menu template from Swiggy" (PRD FR-22/23).
// Search a Swiggy restaurant -> open its real menu (Swiggy MCP) -> tick items ->
// import them as DRAFTS. Swiggy's prices are only shown as a reference; the vendor
// sets their own prices before publishing.
import { useState } from 'react';
import { api } from '../lib/api.js';
import { Button, Chip, ErrorBox, Spinner } from './ui.jsx';
import { VegDot } from './food.jsx';

// Visible label telling the truth about where the data came from
export function SwiggySourceLabel({ simulated, notice }) {
  if (simulated) {
    return (
      <div className="rounded-xl border border-[#f5d36b] bg-[#fff8e1] px-3 py-2 text-xs text-[#7a5a00]">
        <b>⚠ Simulated Swiggy data</b>{notice ? <span className="block">{notice.replace(/^Simulated Swiggy data:\s*/, '')}</span> : null}
      </div>
    );
  }
  return <Chip tone="green">● Live from Swiggy MCP</Chip>;
}

const QUICK = ['biryani', 'momos', 'dosa', 'chaat', 'rolls'];

export default function SwiggyImport({ stallId, onImported }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [menu, setMenu] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');

  async function search(q = query) {
    if (!q.trim()) return;
    setQuery(q); setLoading('search'); setError(''); setMenu(null);
    try { setResults(await api(`/swiggy/search?q=${encodeURIComponent(q.trim())}`)); }
    catch (e) { setError(`Couldn't reach Swiggy, add items manually. (${e.message})`); }
    finally { setLoading(''); }
  }

  async function openMenu(r) {
    setLoading(r.id); setError('');
    try {
      const m = await api(`/swiggy/menu/${r.id}`);
      setMenu(m);
      setSelected(new Set());
    } catch (e) { setError(e.message || "Couldn't reach Swiggy, add items manually."); }
    finally { setLoading(''); }
  }

  const key = (ci, ii) => `${ci}:${ii}`;
  function toggle(k) {
    const next = new Set(selected);
    next.has(k) ? next.delete(k) : next.add(k);
    setSelected(next);
  }
  function toggleCategory(ci, items) {
    const keys = items.map((_, ii) => key(ci, ii));
    const allOn = keys.every((k) => selected.has(k));
    const next = new Set(selected);
    keys.forEach((k) => (allOn ? next.delete(k) : next.add(k)));
    setSelected(next);
  }

  async function doImport() {
    // Swiggy's "Recommended" list repeats dishes from real categories: use the real one
    const isHighlight = (title) => /recommended|bestseller|top picks/i.test(title);
    const realCategory = new Map(); // dish id -> its real category title
    menu.categories.forEach((c) => {
      if (!isHighlight(c.title)) c.items.forEach((it) => { if (!realCategory.has(it.swiggy_id)) realCategory.set(it.swiggy_id, c.title.split(' – ').pop()); });
    });

    const items = [];
    const seen = new Set();
    menu.categories.forEach((c, ci) => c.items.forEach((it, ii) => {
      if (selected.has(key(ci, ii)) && !seen.has(it.swiggy_id)) {
        seen.add(it.swiggy_id); // same dish ticked twice -> import once
        const category = realCategory.get(it.swiggy_id) || (isHighlight(c.title) ? 'Menu' : c.title.split(' – ').pop());
        items.push({ name: it.name.trim(), category, is_veg: it.is_veg, reference_price: it.price });
      }
    }));
    setLoading('import'); setError('');
    try {
      await api(`/vendor/stalls/${stallId}/import`, { method: 'POST', body: { items } });
      setMenu(null); setResults(null); setQuery(''); setSelected(new Set());
      onImported(items.length);
    } catch (e) { setError(e.message); }
    finally { setLoading(''); }
  }

  // ---------- Step 3: pick items from the menu ----------
  if (menu) {
    const count = selected.size;
    return (
      <div>
        <button onClick={() => setMenu(null)} className="text-sm font-semibold text-muted">← Back to results</button>
        <div className="mt-2 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold">{menu.restaurant.name}</h3>
            <p className="text-xs text-muted">{menu.restaurant.area} · {menu.categories.reduce((n, c) => n + c.items.length, 0)} items on Swiggy</p>
          </div>
        </div>
        <div className="mt-2"><SwiggySourceLabel simulated={menu.simulated} notice={menu.notice} /></div>
        <p className="mt-3 text-sm text-muted">Tick the dishes you also sell. They become <b>drafts</b>: you'll set <b>your own prices</b> next.</p>

        <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {menu.categories.map((c, ci) => {
            const on = c.items.filter((_, ii) => selected.has(key(ci, ii))).length;
            return (
              <details key={ci} open={ci < 2} className="rounded-xl border border-line">
                <summary className="flex cursor-pointer items-center justify-between px-3 py-2 text-sm font-bold">
                  <span>{c.title} <span className="font-semibold text-faint">({c.items.length})</span></span>
                  <button type="button" onClick={(e) => { e.preventDefault(); toggleCategory(ci, c.items); }}
                    className="text-xs font-semibold text-brand">{on === c.items.length ? 'Clear' : 'Select all'}</button>
                </summary>
                <ul className="divide-y divide-line border-t border-line">
                  {c.items.map((it, ii) => (
                    <li key={ii}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                        <input type="checkbox" checked={selected.has(key(ci, ii))} onChange={() => toggle(key(ci, ii))} className="h-4 w-4 accent-[#ff5200]" />
                        <VegDot veg={it.is_veg} size={12} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{it.name.trim()}</span>
                        <span className="shrink-0 text-xs text-faint">Swiggy ₹{it.price}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
        {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}
        <Button className="mt-3 w-full" disabled={!count} loading={loading === 'import'} onClick={doImport}>
          {count ? `Import ${count} item${count > 1 ? 's' : ''} as drafts` : 'Tick items to import'}
        </Button>
      </div>
    );
  }

  // ---------- Steps 1-2: search and pick a restaurant ----------
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Swiggy, e.g. momos"
          className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2.5 outline-none focus:border-brand" />
        <Button type="submit" className="!py-2.5" loading={loading === 'search'}>Search</Button>
      </form>
      {!results && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK.map((q) => <button key={q} onClick={() => search(q)} className="rounded-full border border-line px-3 py-1 text-xs font-semibold text-muted hover:border-brand hover:text-brand">{q}</button>)}
        </div>
      )}
      {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}
      {loading === 'search' && <p className="mt-3 flex items-center gap-2 text-sm text-muted"><Spinner small /> Searching Swiggy…</p>}

      {results && loading !== 'search' && (
        <>
          <div className="mt-3"><SwiggySourceLabel simulated={results.simulated} notice={results.notice} /></div>
          {results.restaurants.length === 0 && <p className="mt-3 text-sm text-muted">No restaurants found. Try another word.</p>}
          <ul className="mt-3 space-y-2">
            {results.restaurants.map((r) => (
              <li key={r.id}>
                <button onClick={() => openMenu(r)} disabled={Boolean(loading)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left hover:border-brand disabled:opacity-60">
                  {r.image
                    ? <img src={r.image} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" loading="lazy" />
                    : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-surface">🍽️</span>}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-bold">{r.name}</span>
                      {r.is_ad && <span className="rounded bg-surface px-1 text-[10px] font-bold text-faint">AD</span>}
                    </span>
                    <span className="block truncate text-xs text-muted">{r.cuisines.slice(0, 3).join(', ')} · {r.area}</span>
                    <span className="block text-xs text-muted">{r.rating ? `★ ${r.rating} · ` : ''}{r.cost_for_two}{r.is_open ? '' : ' · Closed now'}</span>
                  </span>
                  {loading === r.id ? <Spinner small /> : <span className="text-brand">→</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
