// Food-specific UI pieces: veg/non-veg marker, quantity stepper, filter chips,
// bottom sheet (pop-up from the bottom), sticky cart bar, stall emoji.
import { Link } from 'react-router-dom';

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

export function StallTile({ tag, size = 'h-20 w-20 text-4xl' }) {
  return <div className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-soft to-[#ffe2d1] ${size}`}>{stallEmoji(tag)}</div>;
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
