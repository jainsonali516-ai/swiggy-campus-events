// Food-specific UI pieces: veg/non-veg marker, quantity stepper, filter chips,
// bottom sheet (pop-up from the bottom), sticky cart bar, stall emoji,
// wait-time badges and stall photos.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { photoUrl } from '../lib/photos.js';
import { api } from '../lib/api.js';

// The square veg (green dot) / non-veg (red triangle) marker used on Indian menus
export function VegDot({ veg, size = 14 }) {
  const color = veg ? 'var(--color-veg)' : 'var(--color-nonveg)';
  return (
    <span
      title={veg ? 'Veg' : 'Non-veg'}
      aria-label={veg ? 'Veg' : 'Non-veg'}
      className="inline-grid shrink-0 place-items-center rounded-[3px] border-[1.5px] bg-white"
      style={{ width: size, height: size, borderColor: color }}
    >
      {veg ? (
        <span className="rounded-full" style={{ width: size * 0.45, height: size * 0.45, background: color }} />
      ) : (
        <span style={{ width: 0, height: 0, borderLeft: `${size * 0.28}px solid transparent`, borderRight: `${size * 0.28}px solid transparent`, borderBottom: `${size * 0.45}px solid ${color}` }} />
      )}
    </span>
  );
}

// "ADD" button that becomes a  −  2  +  stepper once the item is in the cart
export function QtyStepper({ qty, onAdd, onChange, disabled, disabledLabel = 'SOLD OUT' }) {
  if (disabled) {
    return <span className="inline-flex h-9 w-24 items-center justify-center rounded-lg border border-line bg-surface text-center text-xs font-bold text-faint">{disabledLabel}</span>;
  }
  if (!qty) {
    return (
      <button onClick={onAdd} className="h-9 w-24 rounded-lg border border-line bg-white text-sm font-extrabold text-ok shadow-sm hover:bg-ok-soft">
        ADD
      </button>
    );
  }
  return (
    <span className="inline-flex h-9 w-24 items-center justify-between rounded-lg border border-line bg-white text-ok shadow-sm">
      <button onClick={() => onChange(qty - 1)} className="h-full w-8 text-lg font-bold" aria-label="Remove one">−</button>
      <span className="text-sm font-extrabold">{qty}</span>
      <button onClick={() => onChange(qty + 1)} className="h-full w-8 text-lg font-bold" aria-label="Add one">+</button>
    </span>
  );
}

// Horizontal row of filter chips. `filters` is an object like { veg: true, under100: false }.
export const FILTERS = [
  { key: 'veg', label: 'Veg', icon: <VegDot veg size={12} /> },
  { key: 'nonveg', label: 'Non-veg', icon: <VegDot veg={false} size={12} /> },
  { key: 'priceAsc', label: 'Price: low to high' },
  { key: 'under100', label: 'Under ₹100' },
  { key: 'available', label: 'Available now' },
];

export function FilterChips({ filters, onChange }) {
  function toggle(key) {
    const next = { ...filters, [key]: !filters[key] };
    // Veg and Non-veg can't both be on
    if (key === 'veg' && next.veg) next.nonveg = false;
    if (key === 'nonveg' && next.nonveg) next.veg = false;
    onChange(next);
  }
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {FILTERS.map((f) => (
        <button
          key={f.key}
          onClick={() => toggle(f.key)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
            filters[f.key] ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink'
          }`}
        >
          {f.icon}
          {f.label}
          {filters[f.key] && <span className="ml-0.5 text-xs opacity-70">✕</span>}
        </button>
      ))}
    </div>
  );
}

// Pop-up panel that slides up from the bottom (used for confirmations and forms)
export function BottomSheet({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center md:p-6" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-[480px] overflow-y-auto rounded-t-[24px] bg-white p-5 pb-8 shadow-2xl [animation:sheet-up_.2s_ease-out] md:rounded-[24px] md:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line md:hidden" />
        {children}
      </div>
    </div>
  );
}

// Green bar stuck to the bottom of the menu: "2 items | ₹115   View cart →"
export function CartBar({ count, total, stallName }) {
  if (!count) return null;
  return (
    <div className="sticky bottom-0 z-30 bg-gradient-to-t from-white via-white to-white/0 px-4 pb-4 pt-2">
      <Link to="/cart" className="flex items-center justify-between rounded-2xl bg-ok px-4 py-3 text-white shadow-lg md:mx-auto md:max-w-md">
        <span>
          <span className="block text-sm font-extrabold">{count} item{count > 1 ? 's' : ''} | ₹{total}</span>
          {stallName && <span className="block text-xs opacity-90">from {stallName}</span>}
        </span>
        <span className="font-bold">View cart →</span>
      </Link>
    </div>
  );
}

// A friendly picture for each stall (we have no photos in the prototype)
export function stallEmoji(tag = '') {
  const t = tag.toLowerCase();
  const map = [['momo', '🥟'], ['biryani', '🍛'], ['chaat', '🥙'], ['south', '🥞'], ['dosa', '🥞'], ['roll', '🌯'],
    ['shake', '🥤'], ['dessert', '🧁'], ['pizza', '🍕'], ['chai', '☕'], ['snack', '🍜'], ['burger', '🍔'], ['chinese', '🥡']];
  return map.find(([k]) => t.includes(k))?.[1] || '🍽️';
}

export function StallTile({ tag, size = 'h-20 w-20 text-4xl', photo = null }) {
  if (photo) return <img src={photo} alt="" className={`shrink-0 rounded-2xl object-cover ${size}`} />;
  return <div className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-soft to-[#ffe2d1] ${size}`}>{stallEmoji(tag)}</div>;
}

// ---------- Queue and wait time ----------
// A wait of this many minutes or more counts as "long": the student is warned before ordering.
export const LONG_WAIT = 20;
const waitTone = (min) => (min >= LONG_WAIT ? 'bg-nonveg/10 text-nonveg' : min >= 10 ? 'bg-[#fff4d6] text-[#8a6100]' : 'bg-ok-soft text-ok');

// Small badge for stall cards: "🕒 ~9 min · 2 ahead"
export function WaitBadge({ minutes, queue }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold ${waitTone(minutes)}`}
      title={`${queue} order${queue === 1 ? '' : 's'} waiting · about ${minutes} minutes for a new order`}>
      🕒 ~{minutes} min<span className="font-semibold opacity-80">· {queue ? `${queue} ahead` : 'no queue'}</span>
    </span>
  );
}

// Bigger box for the stall page and cart: people ahead + time, and a warning when the wait is long
export function WaitInfo({ minutes, queue, prep, stallName, compact = false }) {
  const long = minutes >= LONG_WAIT;
  return (
    <div className={`rounded-xl p-3 text-sm ${long ? 'border border-nonveg/30 bg-nonveg/5' : 'bg-surface'}`}>
      <p className="font-semibold">
        {queue === 0 ? <>No queue right now 🎉</> : <>{queue} order{queue === 1 ? '' : 's'} ahead of you</>}
        {' · '}your food would be ready in <b className={long ? 'text-nonveg' : 'text-ink'}>about {minutes} min</b>
      </p>
      {!compact && <p className="mt-0.5 text-xs text-muted">Based on about {prep} min per order at {stallName || 'this stall'}. It updates every few seconds.</p>}
      {long && <p className="mt-1 text-xs font-semibold text-nonveg">⚠ Long wait right now. You may want to pick a stall with a shorter queue.</p>}
    </div>
  );
}

// Student rating badge: "★ 4.6 (5)". Green for 4+, orange below. "New" when there are no reviews yet.
export function Rating({ avg, count, big = false }) {
  if (!count) return <span className={`inline-flex items-center rounded-md bg-surface px-1.5 py-0.5 font-semibold text-muted ${big ? 'text-sm' : 'text-xs'}`}>New</span>;
  const good = avg >= 4;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold text-white ${good ? 'bg-ok' : avg >= 3 ? 'bg-[#e0a800]' : 'bg-nonveg'} ${big ? 'text-sm' : 'text-xs'}`}
      title={`${avg} out of 5 from ${count} student review${count === 1 ? '' : 's'}`}>
      ★ {Number(avg).toFixed(1)}<span className="font-semibold opacity-90">({count})</span>
    </span>
  );
}

// Tap-to-rate stars (1-5)
export function StarPicker({ value, onChange }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className={`text-3xl leading-none transition ${n <= value ? 'text-[#f5b400]' : 'text-line hover:text-[#f5b400]/60'}`}>★</button>
      ))}
    </div>
  );
}

// ---------- Stall photos ----------
// A row of photos; tap one to see it large. Used on the stall page and in the Swiggy team's food checks.
export function StallPhotos({ stallId, ids, size = 'h-28 w-40 md:h-36 md:w-52' }) {
  const [open, setOpen] = useState(null);
  if (!ids?.length) return null;
  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {ids.map((id, i) => (
          <button key={id} onClick={() => setOpen(id)} className="shrink-0" aria-label={`Open stall photo ${i + 1}`}>
            <img src={photoUrl(stallId, id)} alt={`Stall photo ${i + 1}`} loading="lazy" className={`rounded-xl border border-line object-cover ${size}`} />
          </button>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setOpen(null)} role="dialog" aria-label="Stall photo">
          <img src={photoUrl(stallId, open)} alt="Stall photo, large" className="max-h-[85vh] max-w-full rounded-xl" />
          <button className="absolute right-4 top-4 rounded-full bg-white px-3 py-1.5 text-sm font-bold">Close ✕</button>
        </div>
      )}
    </>
  );
}

// Short summary of student reviews: Likes / Complaints / Action for the stall.
// Written by AI (Claude or Gemini, whichever key the server has), otherwise a simple keyword summary.
// The label always says which one it is.
export function ReviewSummary({ stallId, compact = false }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    let alive = true;
    api(`/stalls/${stallId}/summary`).then((d) => alive && setS(d.summary)).catch(() => {});
    return () => { alive = false; };
  }, [stallId]);
  if (!s) return null;
  const ai = s.source === 'ai';
  const rows = [['👍 Likes', s.likes], ['👎 Complaints', s.complaints], ['💡 Suggestion', s.action]];
  return (
    <div className={`rounded-xl border ${ai ? 'border-[#7c5cff]/30 bg-[#7c5cff]/5' : 'border-line bg-surface'} ${compact ? 'mt-2 p-2.5' : 'mt-3 p-3'}`} data-testid="review-summary">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">
        {ai ? `✨ AI summary of ${s.review_count} reviews` : `Summary of ${s.review_count} reviews`}
      </p>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => [<dt key={k} className="font-semibold">{k}</dt>, <dd key={k + 'v'}>{v}</dd>])}
      </dl>
      <p className="mt-1.5 text-[11px] text-faint">
        {ai ? `Written by AI (${s.ai_by || 'Claude'}) from student reviews. It can make mistakes.` : 'Basic keyword summary. The AI summary turns on when the server has a Claude or Gemini API key.'}
      </p>
    </div>
  );
}

// "7:30 pm" from a stored pickup time (UTC "YYYY-MM-DD HH:MM:SS"). Shown in India time, where the fest is.
export function pickupTime(at) {
  if (!at) return '';
  const d = new Date(at.replace(' ', 'T') + 'Z');
  const opts = { timeZone: 'Asia/Kolkata' };
  const t = d.toLocaleTimeString('en-IN', { ...opts, hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  const day = (x) => x.toLocaleDateString('en-CA', opts);
  return day(d) === day(new Date()) ? t : `${t} tomorrow`;
}

// Cart: "As soon as possible" or a pickup slot later. value = null (ASAP) or a slot's "at".
export function PickupPicker({ slots, value, onChange, waitMinutes }) {
  const [later, setLater] = useState(Boolean(value));
  if (!slots) return null;
  const choose = (v) => { setLater(v); if (!v) onChange(null); };
  const tab = (on) => `flex-1 rounded-xl border px-3 py-2.5 text-left text-sm ${on ? 'border-brand bg-brand-soft font-semibold' : 'border-line bg-white'}`;
  return (
    <div className="mt-3" data-testid="pickup-picker">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Pickup time</p>
      <div className="flex gap-2">
        <button type="button" className={tab(!later)} onClick={() => choose(false)}>
          ⚡ As soon as possible{waitMinutes ? <span className="block text-xs font-normal text-muted">ready in about {waitMinutes} min</span> : null}
        </button>
        <button type="button" className={tab(later)} onClick={() => choose(true)}>
          🕒 Pick a time{value ? <span className="block text-xs font-normal text-muted">{pickupTime(value)}</span> : <span className="block text-xs font-normal text-muted">skip the queue later</span>}
        </button>
      </div>
      {later && (
        <>
          <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {slots.map((s) => (
              <button key={s.at} type="button" disabled={s.full} onClick={() => onChange(s.at)}
                className={`shrink-0 rounded-lg border px-3 py-2 text-sm ${value === s.at ? 'border-brand bg-brand font-bold text-white' : s.full ? 'border-line bg-surface text-faint line-through' : 'border-line bg-white font-semibold'}`}>
                {pickupTime(s.at)}{s.full ? ' · full' : ''}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">
            {value ? `Your food will be made just before ${pickupTime(value)}. Come to the stall then.` : 'Choose a time. Each slot takes only as many orders as the stall can make in 15 minutes.'}
          </p>
        </>
      )}
    </div>
  );
}
