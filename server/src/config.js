// Loads settings from the root .env file (if it exists) and exposes them
// as one plain object. Every other backend file imports settings from here.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '../..');

try {
  // Built into Node (no dotenv package needed). Missing file = use defaults.
  process.loadEnvFile(path.join(ROOT_DIR, '.env'));
} catch {
  /* no .env yet: defaults below are used */
}

import fs from 'node:fs';

// PUBLIC_APP_URL is read fresh from .env each time it's used, so
// `npm run phone` can switch the QR codes to a new tunnel link without a restart.
function readPublicAppUrl() {
  try {
    const line = fs.readFileSync(path.join(ROOT_DIR, '.env'), 'utf8').match(/^PUBLIC_APP_URL=(.*)$/m);
    if (line && line[1].trim()) return line[1].trim();
  } catch { /* no .env */ }
  // On Render, RENDER_EXTERNAL_URL is the site's own https address.
  return process.env.PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';
}

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret',
  get publicAppUrl() { return readPublicAppUrl(); },
  dbFile: process.env.DB_FILE || path.join(ROOT_DIR, 'server/data/campus.db'),
  // Hosted demo (e.g. Render): the server also serves the built website from client/dist.
  clientDist: path.join(ROOT_DIR, 'client/dist'),
  samplesDir: path.join(ROOT_DIR, 'docs/mcp-samples'),
  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
    subject: process.env.VAPID_SUBJECT || 'mailto:team@example.com',
  },
  swiggy: {
    mcpUrl: process.env.SWIGGY_MCP_URL || 'https://mcp.swiggy.com/food',
    authBase: process.env.SWIGGY_AUTH_BASE || 'https://mcp.swiggy.com',
    redirectUri: process.env.SWIGGY_REDIRECT_URI || 'http://localhost/callback',
    forceFallback: process.env.SWIGGY_FORCE_FALLBACK === 'true',
  },
};
