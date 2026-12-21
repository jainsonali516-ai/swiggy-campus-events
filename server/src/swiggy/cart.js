// NEW-3 "Order from Swiggy": the team's REAL Swiggy cart (live mode) or an in-memory
// pretend cart (fallback mode, labelled "Simulated Swiggy data").
//
// What we learned from the real tools (20 Dec 2026):
//   - update_food_cart REPLACES the whole cart with the cartItems you send
//     (it does not add to it). Quantity 0 is an error, so to remove an item we send
//     the list without it, and an empty cart means flush_food_cart.
//   - A cart holds one restaurant only.
//   - get_food_cart returns items + Swiggy's bill (item_total, delivery_charge,
//     taxes_and_charges, to_pay).
//
// SAFETY: there is no "place order" here. Checkout is a DEMO handled in routes/swiggy.js.
// Prototype limitation: every student shares this ONE Swiggy cart.
import { callTool } from './client.js';
import { getConnection } from './oauth.js';
import { swiggyMode } from './service.js';

// Run cart changes one at a time, so two students tapping at once don't clash
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

const EMPTY = { restaurant: null, items: [], pricing: null };

function addressId() {
  const id = getConnection()?.address_id;
  if (!id) throw Object.assign(new Error('The Swiggy account has no saved delivery address'), { status: 502 });
  return id;
}

function normaliseCart(raw) {
  const c = raw?.data && raw.data.items !== undefined ? raw.data : raw; // get_food_cart nests it in data
  if (!c || !Array.isArray(c.items) || !c.items.length) return { ...EMPTY };
  return {
    restaurant: c.restaurant ? { id: String(c.restaurant.id), name: c.restaurant.name, area: c.restaurant.area || '' } : null,
    items: c.items.map((i) => ({
      menu_item_id: String(i.menu_item_id),
      name: String(i.name || '').trim(),
      quantity: i.quantity,
      is_veg: i.is_veg === true || String(i.is_veg) === '1', // Swiggy's cart uses "1" = veg, "2" = non-veg
      total: Math.round(i.final_price ?? i.total ?? i.subtotal ?? 0),
      in_stock: i.in_stock !== false,
    })),
    pricing: c.pricing ? {
      item_total: Math.round(c.pricing.item_total || 0),
      delivery_charge: Math.round(c.pricing.delivery_charge || 0),
      delivery_strikeoff: Math.round(c.pricing.delivery_charge_strikeoff || 0),
      taxes_and_charges: Math.round(c.pricing.taxes_and_charges || 0),
      to_pay: Math.round(c.pricing.to_pay || 0),
    } : null,
  };
}

// ---------- Fallback: pretend cart kept in memory ----------
let simCart = { ...EMPTY };
function simPricing(items) {
  const itemTotal = items.reduce((n, i) => n + i.total, 0);
  const taxes = Math.round(itemTotal * 0.05 + 10);
  return { item_total: itemTotal, delivery_charge: 0, delivery_strikeoff: 40, taxes_and_charges: taxes, to_pay: itemTotal + taxes };
}

// ---------- Public functions (all return { simulated, restaurant, items, pricing }) ----------

export async function getCart() {
  if (swiggyMode() === 'fallback') return { simulated: true, ...simCart };
  const { data } = await callTool('get_food_cart', { addressId: addressId() });
  return { simulated: false, ...normaliseCart(data) };
}

// Sets the quantity of one dish (0 = remove). `restaurant` = { id, name }, `item` = { menu_item_id, name, price, is_veg }.
// If the cart holds another restaurant's food, refuses unless replace = true.
export function setItemQuantity({ restaurant, item, quantity, replace = false }) {
  return serial(async () => {
    const qty = Math.max(0, Math.min(10, Math.round(Number(quantity) || 0)));
    const current = await getCart();

    const otherRestaurant = current.items.length && current.restaurant && current.restaurant.id !== String(restaurant.id);
    if (otherRestaurant && !replace) {
      throw Object.assign(new Error(`The Swiggy cart has food from ${current.restaurant.name}. Replace it?`),
        { status: 409, code: 'CART_OTHER_RESTAURANT', cartRestaurant: current.restaurant.name });
    }

    // Build the complete new list (Swiggy replaces the cart with exactly this)
    const lines = otherRestaurant ? [] : current.items.map((i) => ({ ...i }));
    const existing = lines.find((l) => l.menu_item_id === String(item.menu_item_id));
    if (existing) existing.quantity = qty;
    else if (qty > 0) lines.push({ menu_item_id: String(item.menu_item_id), name: item.name, quantity: qty, is_veg: Boolean(item.is_veg), total: 0 });
    const keep = lines.filter((l) => l.quantity > 0);

    if (current.simulated) {
      const priceOf = (l) => (l.menu_item_id === String(item.menu_item_id) ? Number(item.price) : l.total / (l.quantity || 1));
      const items = keep.map((l) => ({ ...l, total: Math.round(priceOf(l) * l.quantity) }));
      simCart = items.length ? { restaurant: { id: String(restaurant.id), name: restaurant.name, area: '' }, items, pricing: simPricing(items) } : { ...EMPTY };
      return { simulated: true, ...simCart };
    }

    if (!keep.length) {
      await callTool('flush_food_cart', {});
    } else {
      await callTool('update_food_cart', {
        restaurantId: String(restaurant.id),
        restaurantName: restaurant.name,
        addressId: addressId(),
        cartItems: keep.map((l) => ({ menu_item_id: l.menu_item_id, quantity: l.quantity })),
      });
    }
    return getCart(); // Swiggy's docs: always read the cart back after an update
  });
}

export function clearCart() {
  return serial(async () => {
    if (swiggyMode() === 'fallback') { simCart = { ...EMPTY }; return { simulated: true, ...simCart }; }
    await callTool('flush_food_cart', {});
    return { simulated: false, ...EMPTY };
  });
}
