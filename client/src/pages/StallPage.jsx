// S3: Stall menu (/e/:slug/s/:stallId; also what a stall QR opens).
// Items grouped by category, veg markers, ADD / stepper, filters, sticky cart bar.
// The menu refreshes every 4 s, so a vendor's "sold out" shows up within ~5 s.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useCart } from '../lib/cart.jsx';
import { usePolling } from '../lib/usePolling.js';
import AppShell from '../components/AppShell.jsx';
import { ErrorBox, Chip, Card, EmptyState, Button } from '../components/ui.jsx';
import { BottomSheet, CartBar, FilterChips, QtyStepper, Rating, ReviewSummary, StallPhotos, StallTile, VegDot, WaitInfo } from '../components/food.jsx';
import { photoUrl } from '../lib/photos.js';
import { LoyaltyCard, useLoyaltyCard } from '../components/Loyalty.jsx';

function filterItems(items, f) {
  let list = items.filter((i) => {
    if (f.veg && !i.is_veg) return false;
    if (f.nonveg && i.is_veg) return false;
    if (f.under100 && i.price >= 100) return false;
    if (f.available && !i.is_available) return false;
    return true;
  });
  if (f.priceAsc) list = [...list].sort((a, b) => a.price - b.price);
  return list;
}

export default function StallPage() {
  const { slug, stallId } = useParams();
  const [params] = useSearchParams();
  const cart = useCart();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ veg: params.get('veg') === '1', nonveg: params.get('nonveg') === '1' });
  const [switchFor, setSwitchFor] = useState(null); // item waiting for "Clear cart and switch stall?"
  const [loyalty] = useLoyaltyCard(stallId); // the student's loyalty card here (students only)

  const load = useCallback(() => {
    api(`/stalls/${stallId}/menu`).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [stallId]);
  useEffect(() => { load(); }, [load]);
  usePolling(load, 4000);

  const stall = data?.stall;
  const items = useMemo(() => (data ? filterItems(data.items, filters) : []), [data, filters]);

  // Group by category, unless sorting by price (then one flat list)
  const groups = useMemo(() => {
    if (filters.priceAsc) return [['Sorted by price', items]];
    const map = new Map();
    for (const i of items) map.set(i.category || 'Menu', [...(map.get(i.category || 'Menu') || []), i]);
    return [...map.entries()];
  }, [items, filters.priceAsc]);

  function add(item) {
    if (cart.add(item, stall) === 'conflict') setSwitchFor(item);
  }

  const cartIsHere = cart.cart.stall?.id === stall?.id;

  return (
    <AppShell width="wide">
      <div className="p-4 pb-2 md:p-8 md:pb-4">
        <Link to={`/e/${slug}`} className="text-sm font-semibold text-muted">← All stalls</Link>
        {error && !data && <div className="mt-3"><ErrorBox onRetry={load}>{error}</ErrorBox></div>}
        {!data && !error && <div className="mt-3 space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-card bg-surface" />)}</div>}

        {stall && (
          <>
            {/* Stall header */}
            <div className="mt-3 flex gap-3">
              <StallTile tag={stall.tag} size="h-16 w-16 text-3xl md:h-24 md:w-24 md:text-5xl" photo={stall.photo_ids?.length ? photoUrl(stall.id, stall.photo_ids[0]) : null} />
              <div className="min-w-0">
                <h1 className="text-2xl font-extrabold leading-tight md:text-3xl">{stall.name}</h1>
                <p className="text-sm text-muted">{stall.tag} · {stall.event_name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Rating avg={stall.avg_rating} count={stall.review_count} />
                  {stall.is_open ? <Chip tone="green">Open now</Chip> : <Chip tone="red">Closed</Chip>}
                  {stall.society_name ? <Chip tone="orange">by {stall.society_name}</Chip> : <Chip>Outside vendor</Chip>}
                </div>
              </div>
            </div>
            {stall.description && <p className="mt-3 text-sm text-muted">{stall.description}</p>}
            {stall.photo_ids?.length > 0 && <div className="mt-3"><StallPhotos stallId={stall.id} ids={stall.photo_ids} /></div>}
            {stall.is_open ? <div className="mt-3 md:max-w-2xl"><WaitInfo minutes={stall.wait_minutes} queue={stall.queue_count} prep={stall.prep_minutes} stallName={stall.name} /></div> : null}
            {loyalty ? <LoyaltyCard card={loyalty} /> : stall.loyalty_on ? (
              <p className="mt-3 rounded-xl bg-brand-soft p-3 text-sm md:max-w-2xl" data-testid="loyalty-teaser">🎁 <b>Loyalty card:</b> regulars get 5–10% off, and every 5th order earns a ₹30 reward. Log in as a student to collect stamps.</p>
            ) : null}
            {data.reviews?.length > 0 && <div className="md:max-w-2xl"><ReviewSummary stallId={stall.id} /></div>}
            {data.reviews?.length > 0 && <Reviews reviews={data.reviews} />}
            {!stall.is_open && (
              <div className="mt-3 rounded-xl bg-nonveg/10 p-3 text-sm font-semibold text-nonveg">This stall is closed right now. You can browse, but not order.</div>
            )}
            {error && <div className="mt-3 rounded-xl bg-surface p-2 text-center text-xs text-muted">Connection problem, retrying…</div>}

            <div className="mt-4"><FilterChips filters={filters} onChange={setFilters} /></div>

            {/* Menu */}
            {items.length === 0 && (
              <Card className="mt-4">
                <EmptyState icon="🔍" title={data.items.length ? 'No items match these filters' : 'Menu coming soon'}>
                  {data.items.length > 0 && <button onClick={() => setFilters({})} className="font-semibold text-brand">Clear filters</button>}
                </EmptyState>
              </Card>
            )}
            {groups.map(([category, list]) => (
              <section key={category} className="mt-5 md:mt-8">
                <h2 className="mb-1 text-[15px] font-extrabold md:text-lg">{category} <span className="font-semibold text-faint">({list.length})</span></h2>
                <ul className="divide-y divide-line md:grid md:grid-cols-2 md:gap-x-10 md:divide-y-0">
                  {list.map((i) => (
                    <li key={i.id} className={`flex items-center justify-between gap-3 py-4 md:border-b md:border-line ${i.is_available ? '' : 'opacity-55'}`}>
                      <div className="min-w-0">
                        <VegDot veg={i.is_veg} />
                        <p className="mt-1 font-bold leading-snug">{i.name}</p>
                        <p className="text-[15px] font-semibold">₹{i.price}</p>
                        {!i.is_available && <p className="text-xs font-semibold text-nonveg">Sold out for now</p>}
                      </div>
                      <QtyStepper
                        qty={cartIsHere ? cart.qtyOf(i.id) : 0}
                        disabled={!i.is_available || !stall.is_open}
                        onAdd={() => add(i)}
                        onChange={(q) => cart.setQty(i.id, q)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>

      <CartBar count={cart.count} total={cart.total} stallName={cart.cart.stall?.name} />

      {/* One stall per cart (PRD FR-11) */}
      <BottomSheet open={Boolean(switchFor)} onClose={() => setSwitchFor(null)}>
        <h2 className="text-xl font-extrabold">Clear cart and switch stall?</h2>
        <p className="mt-2 text-sm text-muted">
          Your cart has items from <b className="text-ink">{cart.cart.stall?.name}</b>. You can order from one stall at a time.
          Clear it and add <b className="text-ink">{switchFor?.name}</b> from {stall?.name}?
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => setSwitchFor(null)}>Keep cart</Button>
          <Button onClick={() => { cart.replaceWith(switchFor, stall); setSwitchFor(null); }}>Clear & switch</Button>
        </div>
      </BottomSheet>
    </AppShell>
  );
}

// Written student reviews: the latest 3, then "See all reviews"
function Reviews({ reviews }) {
  const [all, setAll] = useState(false);
  const shown = all ? reviews : reviews.slice(0, 3);
  const when = (sql) => new Date(sql.replace(' ', 'T') + 'Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return (
    <div className="mt-3 rounded-xl bg-surface p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">What students say ({reviews.length} written review{reviews.length === 1 ? '' : 's'})</p>
      <ul className="mt-2 space-y-2 text-sm md:grid md:grid-cols-3 md:gap-3 md:space-y-0">
        {shown.map((r, i) => (
          <li key={i} className="rounded-lg bg-white p-2.5">
            <p><span className="font-bold text-[#c98f00]">{'★'.repeat(r.rating)}</span><span className="text-line">{'★'.repeat(5 - r.rating)}</span></p>
            <p className="mt-0.5">"{r.comment}"</p>
            <p className="mt-0.5 text-xs text-muted">{r.student_name} · {when(r.created_at)}</p>
          </li>
        ))}
      </ul>
      {reviews.length > 3 && (
        <button onClick={() => setAll(!all)} className="mt-2 text-sm font-semibold text-brand">
          {all ? 'Show fewer' : `See all ${reviews.length} reviews`}
        </button>
      )}
    </div>
  );
}
