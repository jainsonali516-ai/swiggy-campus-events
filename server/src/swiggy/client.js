// Swiggy Food MCP client (official @modelcontextprotocol/sdk, Streamable HTTP).
//
// SAFETY: only tools in ALLOWED_TOOLS can ever be called. Anything that places,
// pays for or confirms a real order is impossible to call from this app.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { config } from '../config.js';
import { getValidAccessToken } from './oauth.js';

// Read-only discovery/menu/address tools + cart add/update/view/clear (NEW-3).
export const ALLOWED_TOOLS = new Set([
  'search_restaurants',
  'get_restaurant_menu',
  'search_menu',
  'get_addresses',     // read-only address lookup (needed for addressId)
  'update_food_cart',  // add/update items in the team's Swiggy cart
  'get_food_cart',
  'flush_food_cart',   // clear the cart after a demo
]);

// Listed only to document what is deliberately blocked. The allow-list above is
// what actually protects us: any tool not in it is refused.
export const NEVER_CALL = [
  'place_food_order', 'confirm_order', 'get_payment_options', 'check_payment_status',
  'apply_food_coupon', 'create_address', 'delete_address',
];

export class SwiggyNotConnectedError extends Error {
  constructor() { super('Swiggy is not connected'); this.code = 'SWIGGY_NOT_CONNECTED'; }
}

let cached = null; // { client, token, usedAt }: one session reused for all calls (per Swiggy docs)
const MAX_IDLE_MS = 2 * 60 * 1000; // after 2 idle minutes, start a fresh session instead

async function getClient() {
  const token = await getValidAccessToken();
  if (!token) throw new SwiggyNotConnectedError();
  if (cached && cached.token === token && Date.now() - cached.usedAt < MAX_IDLE_MS) {
    cached.usedAt = Date.now();
    return cached.client;
  }
  if (cached) await cached.client.close().catch(() => {});

  const client = new Client({ name: 'campus-events-prototype', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(new URL(config.swiggy.mcpUrl), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  cached = { client, token, usedAt: Date.now() };
  return client;
}

export async function listTools() {
  const client = await getClient();
  return client.listTools();
}

// Calls one Swiggy tool and returns { raw, data }.
// Swiggy returns { success, data, message } — read from structuredContent when present.
export async function callTool(name, args = {}) {
  if (!ALLOWED_TOOLS.has(name)) {
    throw new Error(`Blocked: Swiggy tool "${name}" is not on the allow-list`);
  }
  let raw;
  for (let attempt = 1; ; attempt++) {
    try {
      const client = await getClient();
      raw = await client.callTool({ name, arguments: args }, undefined, { timeout: 30_000 });
      break;
    } catch (err) {
      // A connection left idle for a long time can go stale ("fetch failed").
      // Throw the session away and retry ONCE with a fresh one. The cart tools are safe
      // to repeat: update_food_cart sets the whole cart, flush empties it.
      const old = cached;
      cached = null;
      old?.client.close().catch(() => {});
      const networkError = /fetch failed|ECONNRESET|socket|terminated|other side closed|timed out/i.test(`${err.message} ${err.cause?.message || ''} ${err.cause?.code || ''}`);
      if (attempt >= 2 || !networkError) throw err;
      console.warn(`[swiggy] ${name}: connection problem (${err.cause?.code || err.message}), retrying with a fresh session`);
    }
  }
  let body = raw.structuredContent;
  if (!body) {
    const text = raw.content?.find((c) => c.type === 'text')?.text;
    try { body = text ? JSON.parse(text) : null; } catch { body = { text }; }
  }
  if (raw.isError || body?.success === false) {
    let msg = body?.message || body?.error || raw.content?.[0]?.text || 'Swiggy tool error';
    if (typeof msg === 'object') msg = msg.message || JSON.stringify(msg).slice(0, 200);
    const err = new Error(`Swiggy ${name} failed: ${msg}`);
    err.raw = raw;
    throw err;
  }
  return { raw, data: body?.data ?? body };
}
