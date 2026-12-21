// Swiggy MCP spike (Phase 1).
//
//   npm run spike                 -> sign in if needed, then READ-ONLY calls
//   npm run spike -- --login      -> force a fresh Swiggy sign-in
//   npm run spike -- --cart-write -> also add 1 item to the real Swiggy cart,
//                                    read the cart back, then clear (flush) it
//
// Saves raw responses to docs/mcp-samples/. Personal data (address lines,
// phone numbers) is masked before saving. NEVER places an order: callTool()
// refuses anything outside the allow-list in src/swiggy/client.js.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { exec } from 'node:child_process';
import { config } from '../src/config.js';
import * as oauth from '../src/swiggy/oauth.js';
import { callTool, listTools, ALLOWED_TOOLS } from '../src/swiggy/client.js';

const args = new Set(process.argv.slice(2));
const OUT = config.samplesDir;
fs.mkdirSync(OUT, { recursive: true });

function save(name, data) {
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data, null, 2));
  console.log(`  saved docs/mcp-samples/${name}`);
}

// Mask personal data before a sample is written to the repo.
function redact(value) {
  const SENSITIVE = /^(addressLine|addressLine2|fullAddress|phoneNumber|phone|userPhone|userName|receiverName|receiverPhone|name_of_user|email|lat|lng|latitude|longitude|deliveryAddress)$/i;
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) =>
      [k, SENSITIVE.test(k) && (typeof v !== 'object' || v === null) ? '[redacted]' : redact(v)]));
  }
  return value;
}

// Address and cart responses also repeat the full address in their plain-text
// summary (content[].text), so drop that text entirely for those tools.
function redactWithText(raw) {
  const r = redact(raw);
  if (Array.isArray(r.content)) {
    r.content = r.content.map((c) => (c.type === 'text' ? { ...c, text: '[text summary removed: may contain address]' } : c));
  }
  return r;
}

// ---- Step 1: OAuth sign-in (opens your browser; you log in with phone + OTP) ----
async function signIn() {
  const redirectUri = config.swiggy.redirectUri;
  const redirect = new URL(redirectUri);
  const meta = await oauth.discover();
  save('oauth-discovery.json', meta);
  const clientId = await oauth.registerClient(meta, redirectUri);
  const { verifier, challenge } = oauth.makePkce();
  const state = crypto.randomBytes(12).toString('hex');
  const authUrl = oauth.buildAuthorizeUrl(meta, { clientId, redirectUri, challenge, state });

  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, redirectUri);
      if (u.pathname !== redirect.pathname) { res.writeHead(404).end(); return; }
      const err = u.searchParams.get('error');
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(err ? `<h3>Swiggy sign-in failed: ${err}</h3>` : '<h3>Swiggy connected. You can close this tab.</h3>');
      server.close();
      if (err) return reject(new Error(`OAuth error: ${err} ${u.searchParams.get('error_description') || ''}`));
      if (u.searchParams.get('state') !== state) return reject(new Error('OAuth state mismatch'));
      resolve(u.searchParams.get('code'));
    });
    server.listen(Number(redirect.port || 80), () => {
      console.log('\nOpen this URL and sign in to Swiggy (it should open automatically):\n');
      console.log(authUrl + '\n');
      exec(`open "${authUrl}"`);
    });
    server.on('error', reject);
    setTimeout(() => { server.close(); reject(new Error('Timed out waiting for Swiggy sign-in (5 min)')); }, 300_000);
  });

  const tokens = await oauth.exchangeCode(meta, { code, verifier, redirectUri, clientId });
  oauth.saveTokens(tokens, { clientId });
  console.log(`Signed in. Token stored server-side (expires in ${Math.round(tokens.expires_in / 3600)} h).`);
}

async function step(label, fn) {
  console.log(`\n> ${label}`);
  try { return await fn(); } catch (err) {
    console.log(`  FAILED: ${err.message}`);
    if (err.raw) save(`error-${label.split(' ')[0]}.json`, redact(err.raw));
    return null;
  }
}

async function main() {
  if (args.has('--login') || !oauth.getConnection()?.access_token) await signIn();

  // ---- Step 2: tools/list (the authoritative tool names + input schemas) ----
  const tools = await step('tools/list', async () => {
    const r = await listTools();
    save('tools-list.json', r);
    for (const t of r.tools) {
      const req = t.inputSchema?.required?.join(', ') || '-';
      console.log(`  ${ALLOWED_TOOLS.has(t.name) ? '[allowed]' : '[blocked]'} ${t.name}  (required: ${req})`);
    }
    return r.tools;
  });
  if (!tools) throw new Error('tools/list failed; is the token valid? Try: npm run spike -- --login');

  // ---- Step 3: saved address (read-only), needed by menu and cart tools ----
  const addressId = await step('get_addresses', async () => {
    const { raw, data } = await callTool('get_addresses', {});
    save('get_addresses.json', redactWithText(raw));
    const id = data?.resolution?.defaultAddressId || data?.addresses?.[0]?.id;
    console.log(`  ${data?.addresses?.length ?? 0} saved address(es); using addressId ${id ?? '(none)'}`);
    if (id) oauth.saveAddressId(id);
    return id;
  });
  const loc = addressId ? { addressId } : {};

  // ---- Step 4: restaurant search ----
  const restaurants = await step('search_restaurants "biryani"', async () => {
    const { raw, data } = await callTool('search_restaurants', { query: 'biryani', ...loc });
    save('search_restaurants.json', redact(raw));
    const list = data?.restaurants || [];
    list.slice(0, 5).forEach((r) => console.log(`  ${r.id}  ${r.name}  [${r.availabilityStatus}]  ${r.costForTwo ?? ''}`));
    return list;
  });

  // ---- Step 5: one restaurant's menu ----
  const pick = restaurants?.find((r) => r.availabilityStatus === 'OPEN' && r.id) || restaurants?.find((r) => r.id);
  let menuItem = null;
  if (pick) {
    await step(`get_restaurant_menu ${pick.name}`, async () => {
      const { raw, data } = await callTool('get_restaurant_menu', { restaurantId: String(pick.id), ...loc, page: 1, pageSize: 8 });
      save('get_restaurant_menu.json', redact(raw));
      const cats = data?.categories || [];
      console.log(`  ${cats.length} categories on page 1, hasMore=${data?.hasMore}`);
      const items = cats.flatMap((c) => c.items || (c.subcategories || []).flatMap((s) => s.items || []));
      items.slice(0, 5).forEach((i) => console.log(`  ${i.isVeg ? 'veg ' : 'nveg'} Rs${i.price}  ${i.name} (${i.inStock ? 'in stock' : 'sold out'})`));
    });
  }

  // ---- Step 6: dish search (gives the IDs the cart tool needs) ----
  await step('search_menu "veg biryani"', async () => {
    const q = { query: 'veg biryani', ...loc };
    if (pick) q.restaurantIdOfAddedItem = String(pick.id);
    const { raw, data } = await callTool('search_menu', q);
    save('search_menu.json', redact(raw));
    const items = data?.items || [];
    menuItem = items.find((i) => i.inStock && !i.hasVariants && !i.hasAddons) || null;
    console.log(`  ${items.length} dishes; simple in-stock dish for cart test: ${menuItem ? menuItem.name : 'none'}`);
  });

  // ---- Step 7: cart (read-only view) ----
  if (addressId) {
    await step('get_food_cart', async () => {
      const { raw } = await callTool('get_food_cart', { addressId });
      save('get_food_cart.json', redactWithText(raw));
    });
  } else {
    console.log('\n> get_food_cart skipped: it requires an addressId and the account has no saved address.');
  }

  // ---- Step 8 (opt-in): add to the real cart, read it, then clear it. Never orders. ----
  if (args.has('--cart-write') && menuItem && addressId) {
    await step('update_food_cart (add 1 item)', async () => {
      const { raw } = await callTool('update_food_cart', {
        restaurantId: String(menuItem.restaurant_id),
        restaurantName: menuItem.restaurant_name,
        addressId,
        cartItems: [{ menu_item_id: String(menuItem.menu_item_id), quantity: 1 }],
      });
      save('update_food_cart.json', redactWithText(raw));
    });
    await step('get_food_cart (after add)', async () => {
      const { raw, data } = await callTool('get_food_cart', { addressId });
      save('get_food_cart-after-add.json', redactWithText(raw));
      console.log(`  to_pay: ${JSON.stringify(data?.data?.pricing ?? data?.pricing ?? null)}`);
    });
    await step('flush_food_cart', async () => {
      const { raw } = await callTool('flush_food_cart', {});
      save('flush_food_cart.json', redactWithText(raw));
    });
  }

  console.log('\nSpike finished. No order was placed.');
  process.exit(0);
}

main().catch((err) => { console.error('\nSpike failed:', err.message); process.exit(1); });
