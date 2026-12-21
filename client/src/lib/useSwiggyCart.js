// The team's shared Swiggy cart, as returned by our backend (which calls Swiggy MCP).
//   const { cart, loading, busyId, error, conflict, setQty, confirmReplace, cancelReplace, refresh } = useSwiggyCart();
// setQty(restaurant, item, qty): if the cart holds another restaurant, `conflict` is set and
// the page asks "Replace it?"; then confirmReplace() retries with replace = true.
import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

export function useSwiggyCart() {
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(null); // { message, args }

  const refresh = useCallback(() => {
    return api('/swiggy/cart')
      .then((c) => { setCart(c); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function send(restaurant, item, quantity, replace = false) {
    setBusyId(item.menu_item_id); setError('');
    try {
      const c = await api('/swiggy/cart/items', { method: 'PUT', body: { restaurant, item, quantity, replace } });
      setCart(c); setConflict(null);
    } catch (e) {
      if (e.data?.code === 'CART_OTHER_RESTAURANT') setConflict({ message: e.message, args: [restaurant, item, quantity] });
      else setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  const qtyOf = (menuItemId) => cart?.items.find((i) => i.menu_item_id === String(menuItemId))?.quantity || 0;

  return {
    cart, loading, busyId, error, conflict, refresh, qtyOf,
    setQty: (restaurant, item, qty) => send(restaurant, item, qty),
    confirmReplace: () => conflict && send(...conflict.args, true),
    cancelReplace: () => setConflict(null),
    count: cart?.items.reduce((n, i) => n + i.quantity, 0) || 0,
  };
}
