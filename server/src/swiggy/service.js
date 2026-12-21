// Swiggy features used by the app, with a fallback.
//
//   searchRestaurants(q) and getMenu(id) try the LIVE Swiggy MCP first.
//   If Swiggy isn't connected, is forced off (SWIGGY_FORCE_FALLBACK=true) or a call fails,
//   they return CACHED real Swiggy data from docs/mcp-samples/fallback/ with
//   simulated: true, so the UI shows a "Simulated Swiggy data" label.
//
// Every result has the shape { simulated, notice?, ...data }.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { callTool } from './client.js';
import { getConnection } from './oauth.js';

export const FALLBACK_DIR = path.join(config.samplesDir, 'fallback');
const MAX_MENU_PAGES = 5;            // 8 categories per page -> up to 40 categories
const menuCache = new Map();         // restaurantId -> { at, data } (live menus, 10 min)

export function swiggyMode() {
  if (config.swiggy.forceFallback) return 'fallback';
  return getConnection()?.access_token ? 'live' : 'fallback';
}

function locationArgs() {
  const addressId = getConnection()?.address_id;
  return addressId ? { addressId } : {};
}

// ---------- Normalising Swiggy's responses into our own simple shapes ----------

export function normaliseRestaurant(r) {
  return {
    id: String(r.id),
    name: String(r.name || '').replace(/\s*\(Ad\)\s*$/i, ''),
    is_ad: /\(Ad\)\s*$/i.test(r.name || ''),
    cuisines: r.cuisines || [],
    area: r.areaName || '',
    cost_for_two: r.costForTwo || '',
    rating: r.avgRating ?? null,
    delivery_time: r.deliveryTimeRange || (r.deliveryTimeMinutes ? `${r.deliveryTimeMinutes} mins` : ''),
    is_open: (r.availabilityStatus || 'OPEN') === 'OPEN',
    image: r.imageUrl || null,
  };
}

function normaliseItem(i) {
  return {
    swiggy_id: String(i.id ?? i.menu_item_id ?? ''),
    name: i.name,
    description: i.description || '',
    price: Math.round(Number(i.price) || 0),   // Swiggy's price, shown only as a reference
    is_veg: Boolean(i.isVeg),
    in_stock: i.inStock === undefined ? true : Boolean(i.inStock),
    has_options: Boolean(i.hasVariants || i.hasAddons),
    image: i.imageUrl || null,
  };
}

// Swiggy categories may contain subcategories; flatten to [{ title, items }]
function flattenCategories(categories = []) {
  const out = [];
  for (const c of categories) {
    if (c.items?.length) out.push({ title: c.title, items: c.items.map(normaliseItem) });
    for (const s of c.subcategories || []) {
      if (s.items?.length) out.push({ title: `${c.title} – ${s.title}`, items: s.items.map(normaliseItem) });
    }
  }
  return out;
}

// ---------- Fallback (cached real Swiggy data) ----------

function readFallback(file) {
  const p = path.join(FALLBACK_DIR, file);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

function fallbackSearch(query, notice) {
  const all = readFallback('restaurants.json') || [];
  const q = query.toLowerCase();
  const hits = all.filter((r) => r.name.toLowerCase().includes(q) || r.cuisines.some((c) => c.toLowerCase().includes(q)));
  return {
    simulated: true,
    notice: notice + (hits.length ? '' : ` No cached match for "${query}", so all cached restaurants are shown.`),
    restaurants: hits.length ? hits : all,
  };
}

// ---------- Public functions ----------

export async function searchRestaurants(query) {
  const q = String(query || '').trim();
  if (!q) throw Object.assign(new Error('Type something to search, e.g. "biryani"'), { status: 400 });

  if (swiggyMode() === 'fallback') return fallbackSearch(q, 'Simulated Swiggy data: showing cached Swiggy results.');
  try {
    const { data } = await callTool('search_restaurants', { query: q, ...locationArgs() });
    return { simulated: false, restaurants: (data.restaurants || []).filter((r) => r.id).map(normaliseRestaurant) };
  } catch (err) {
    console.warn('[swiggy] search failed, using fallback:', err.message);
    return fallbackSearch(q, "Couldn't reach Swiggy just now: showing cached (simulated) Swiggy data. You can also add items manually.");
  }
}

// Fetches the WHOLE menu (all pages). Returns { simulated, restaurant, categories }
export async function getMenu(restaurantId) {
  const id = String(restaurantId);
  const fallback = (notice) => {
    const cached = readFallback(`menu-${id.replace(/\D/g, '')}.json`);
    if (!cached) {
      throw Object.assign(new Error("Couldn't reach Swiggy, and this menu isn't cached. Add items manually instead."), { status: 502 });
    }
    return { simulated: true, notice, ...cached };
  };

  if (swiggyMode() === 'fallback') return fallback('Simulated Swiggy data: this is a cached Swiggy menu.');

  const hit = menuCache.get(id);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;

  try {
    let page = 1;
    let restaurant = null;
    const categories = [];
    for (;;) {
      const { data } = await callTool('get_restaurant_menu', { restaurantId: id, ...locationArgs(), page, pageSize: 8 });
      restaurant ||= data.restaurant;
      categories.push(...flattenCategories(data.categories));
      if (!data.hasMore || page >= MAX_MENU_PAGES) break;
      page++;
    }
    const result = {
      simulated: false,
      restaurant: { id, name: restaurant?.name || '', area: restaurant?.areaName || '', cuisines: restaurant?.cuisines || [] },
      categories,
    };
    menuCache.set(id, { at: Date.now(), data: result });
    return result;
  } catch (err) {
    console.warn('[swiggy] menu failed, using fallback:', err.message);
    return fallback("Couldn't reach Swiggy just now: showing a cached (simulated) Swiggy menu.");
  }
}
