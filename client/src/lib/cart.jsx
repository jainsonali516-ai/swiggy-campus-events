// The cart. It holds items from ONE stall only (PRD FR-11) and is saved in
// localStorage, so it survives a page reload.
//   const { cart, count, total, add, setQty, clear } = useCart();
//   add(item, stall) returns 'conflict' if the cart already has another stall's items.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'ce_cart';
const EMPTY = { stall: null, lines: {} }; // stall: { id, name, event_slug }, lines: { [itemId]: {id,name,price,is_veg,qty} }

const CartContext = createContext(null);

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || EMPTY; } catch { return EMPTY; }
}

export function CartProvider({ children }) {
  const [cart, setCart] = useState(load);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(cart)); }, [cart]);

  const value = useMemo(() => {
    const lines = Object.values(cart.lines);
    const count = lines.reduce((n, l) => n + l.qty, 0);
    const total = lines.reduce((n, l) => n + l.qty * l.price, 0);

    function add(item, stall) {
      if (cart.stall && cart.stall.id !== stall.id && count > 0) return 'conflict';
      const current = cart.lines[item.id]?.qty || 0;
      setCart({
        stall: { id: stall.id, name: stall.name, event_slug: stall.event_slug },
        lines: { ...cart.lines, [item.id]: { id: item.id, name: item.name, price: item.price, is_veg: item.is_veg, qty: Math.min(current + 1, 20) } },
      });
      return 'ok';
    }

    // Empties the cart, then adds this item (after "Clear cart and switch stall?")
    function replaceWith(item, stall) {
      setCart({
        stall: { id: stall.id, name: stall.name, event_slug: stall.event_slug },
        lines: { [item.id]: { id: item.id, name: item.name, price: item.price, is_veg: item.is_veg, qty: 1 } },
      });
    }

    function setQty(itemId, qty) {
      const next = { ...cart.lines };
      if (qty <= 0) delete next[itemId];
      else next[itemId] = { ...next[itemId], qty: Math.min(qty, 20) };
      setCart(Object.keys(next).length ? { ...cart, lines: next } : EMPTY);
    }

    const qtyOf = (itemId) => cart.lines[itemId]?.qty || 0;
    const clear = () => setCart(EMPTY);

    return { cart, lines, count, total, add, replaceWith, setQty, qtyOf, clear };
  }, [cart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
