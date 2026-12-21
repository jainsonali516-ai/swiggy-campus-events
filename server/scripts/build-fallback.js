// Saves a few REAL Swiggy restaurants + full menus as fallback data, so the app still
// works (clearly labelled "Simulated Swiggy data") if Swiggy can't be reached during a demo.
//   node scripts/build-fallback.js
// Needs a Swiggy connection (run `npm run spike` first). Read-only calls only.
import fs from 'node:fs';
import path from 'node:path';
import { FALLBACK_DIR, getMenu, searchRestaurants, swiggyMode } from '../src/swiggy/service.js';

if (swiggyMode() !== 'live') {
  console.error('Swiggy is not connected (or SWIGGY_FORCE_FALLBACK=true). Run `npm run spike` first.');
  process.exit(1);
}
fs.mkdirSync(FALLBACK_DIR, { recursive: true });

const restaurants = [];
for (const q of ['biryani', 'momos', 'dosa']) {
  const { restaurants: found, simulated } = await searchRestaurants(q);
  if (simulated) throw new Error('Live search failed');
  const pick = found.find((r) => r.is_open && !r.is_ad) || found.find((r) => r.is_open) || found[0];
  const menu = await getMenu(pick.id);
  const { simulated: _s, notice: _n, ...menuData } = menu;
  fs.writeFileSync(path.join(FALLBACK_DIR, `menu-${pick.id}.json`), JSON.stringify(menuData, null, 2));
  restaurants.push(pick);
  console.log(`"${q}": ${pick.name} (${pick.id}): ${menu.categories.reduce((n, c) => n + c.items.length, 0)} items`);
}
fs.writeFileSync(path.join(FALLBACK_DIR, 'restaurants.json'), JSON.stringify(restaurants, null, 2));
console.log(`Saved to ${FALLBACK_DIR}`);
process.exit(0);
