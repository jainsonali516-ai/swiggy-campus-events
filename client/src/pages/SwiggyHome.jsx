// NEW-3 "Order from Swiggy" (/swiggy): search real Swiggy restaurants near campus.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useSwiggyCart } from '../lib/useSwiggyCart.js';
import AppShell from '../components/AppShell.jsx';
import { Button, ErrorBox, Spinner } from '../components/ui.jsx';
import { SwiggySourceLabel } from '../components/SwiggyImport.jsx';

const QUICK = ['biryani', 'pizza', 'momos', 'dosa', 'burger', 'rolls'];
const LAST_KEY = 'ce_swiggy_last_search';

// Shared bottom bar showing the current Swiggy cart
export function SwiggyCartBar({ cart, count }) {
  if (!count) return null;
  return (
    <div className="sticky bottom-0 z-30 bg-gradient-to-t from-white via-white to-white/0 px-4 pb-4 pt-2">
      <Link to="/swiggy/cart" className="flex items-center justify-between rounded-2xl bg-ok px-4 py-3 text-white shadow-lg md:mx-auto md:max-w-md">
        <span>
          <span className="block text-sm font-extrabold">{count} item{count > 1 ? 's' : ''} | ₹{cart.pricing?.item_total ?? ''}</span>
          <span className="block text-xs opacity-90">Swiggy cart · {cart.restaurant?.name}</span>
        </span>
        <span className="font-bold">View cart →</span>
      </Link>
    </div>
  );
}

// Explains the prototype limits on every "Order from Swiggy" screen
export function SharedCartNote({ simulated = false }) {
  return (
    <p className="rounded-xl bg-surface p-3 text-xs text-muted">
      {simulated ? (
        <><b className="text-ink">Prototype:</b> showing <b>saved</b> Swiggy menus (real dishes and prices, saved earlier). The cart and bill are simulated here.
        Checkout is a <b>demo</b>: no real order is placed.</>
      ) : (
        <><b className="text-ink">Prototype:</b> real Swiggy search, menus and cart via Swiggy MCP. Checkout is a <b>demo</b>: no real order is placed.
        All students share the team's one Swiggy connection and cart.</>
      )}
    </p>
  );
}

export default function SwiggyHome() {
  const cart = useSwiggyCart();
  const saved = JSON.parse(sessionStorage.getItem(LAST_KEY) || 'null');
  const [query, setQuery] = useState(saved?.query || '');
  const [results, setResults] = useState(saved?.results || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState(null); // 'live' or 'fallback'
  useEffect(() => { api('/swiggy/status').then((d) => setMode(d.mode)).catch(() => {}); }, []);

  async function search(q = query) {
    if (!q.trim()) return;
    setQuery(q); setLoading(true); setError('');
    try {
      const r = await api(`/swiggy/search?q=${encodeURIComponent(q.trim())}`);
      setResults(r);
      sessionStorage.setItem(LAST_KEY, JSON.stringify({ query: q, results: r })); // keep results when coming back
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  return (
    <AppShell title="Order from Swiggy" width="wide">
      <div className="space-y-4 p-4 pb-6 md:p-8">
        <Link to="/" className="text-sm font-semibold text-muted">← Back to the fest</Link>
        <div>
          <h1 className="text-2xl font-extrabold md:text-3xl">🛵 Order from Swiggy</h1>
          <p className="text-sm text-muted">Craving something the stalls don't have? Browse restaurants that deliver near campus.</p>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex gap-2 md:max-w-2xl">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search restaurants or dishes"
            className="min-w-0 flex-1 rounded-xl border border-line px-3 py-3 outline-none focus:border-brand" />
          <Button type="submit" loading={loading}>Search</Button>
        </form>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {QUICK.map((q) => (
            <button key={q} onClick={() => search(q)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold capitalize ${query === q ? 'border-ink bg-ink text-white' : 'border-line'}`}>{q}</button>
          ))}
        </div>

        {error && <ErrorBox onRetry={() => search()}>{error}</ErrorBox>}
        {loading && <p className="flex items-center gap-2 text-sm text-muted"><Spinner small /> Searching Swiggy…</p>}

        {results && !loading && (
          <>
            <SwiggySourceLabel simulated={results.simulated} notice={results.notice} />
            {results.restaurants.length === 0 && <p className="text-sm text-muted">No restaurants found. Try another word.</p>}
            <ul className="space-y-3 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 lg:grid-cols-3">
              {results.restaurants.map((r) => (
                <li key={r.id}>
                  <Link to={`/swiggy/r/${r.id}`} state={{ restaurant: r }}
                    className={`flex gap-3 rounded-card border border-line bg-white p-3 hover:shadow-md ${r.is_open ? '' : 'opacity-50'}`}>
                    {r.image
                      ? <img src={r.image} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
                      : <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-surface text-3xl">🍽️</span>}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[17px] font-extrabold">{r.name}</span>
                        {r.is_ad && <span className="rounded bg-surface px-1 text-[10px] font-bold text-faint">AD</span>}
                      </span>
                      <span className="block text-sm font-semibold">{r.rating ? <>★ {r.rating}</> : null}{r.delivery_time ? ` · ${r.delivery_time}` : ''}</span>
                      <span className="block truncate text-sm text-muted">{r.cuisines.slice(0, 3).join(', ')}</span>
                      <span className="block truncate text-sm text-muted">{r.area}{r.cost_for_two ? ` · ${r.cost_for_two}` : ''}</span>
                      {!r.is_open && <span className="text-xs font-semibold text-nonveg">Closed now</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {!results && !loading && <div className="md:max-w-2xl"><SharedCartNote simulated={mode === 'fallback'} /></div>}
      </div>
      <SwiggyCartBar cart={cart.cart} count={cart.count} />
    </AppShell>
  );
}
