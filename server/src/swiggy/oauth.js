// Swiggy OAuth 2.1 (PKCE + Dynamic Client Registration), as documented at
// https://mcp.swiggy.com/builders/docs/start/authenticate/
//
// Verified on 20 Dec 2026:
//   - discovery: GET https://mcp.swiggy.com/.well-known/oauth-authorization-server
//   - registration (DCR) returns client_id "swiggy-mcp" for every client
//   - token endpoint expects a JSON body (not form-encoded)
//   - access token lasts ~5 days; refresh tokens rotate (always save the newest)
//
// Tokens are stored ONLY in the server-side SQLite table `swiggy_connection`.
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';

const AUTH = config.swiggy.authBase;

export async function discover() {
  const res = await fetch(`${AUTH}/.well-known/oauth-authorization-server`);
  if (!res.ok) throw new Error(`Swiggy discovery failed: HTTP ${res.status}`);
  return res.json();
}

// Dynamic Client Registration: tells Swiggy our redirect URI, returns a client_id.
export async function registerClient(meta, redirectUri) {
  const res = await fetch(meta.registration_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Campus Events concept prototype (localhost)',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  if (!res.ok) throw new Error(`Swiggy client registration failed: HTTP ${res.status}`);
  return (await res.json()).client_id;
}

// PKCE: a random "verifier" kept secret here, and its SHA-256 "challenge" sent to Swiggy.
export function makePkce() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function buildAuthorizeUrl(meta, { clientId, redirectUri, challenge, state }) {
  const url = new URL(meta.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    scope: 'mcp:tools',
  }).toString();
  return url.toString();
}

async function postToken(meta, body) {
  const res = await fetch(meta?.token_endpoint || `${AUTH}/auth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Swiggy token error: ${json.error || res.status} ${json.error_description || ''}`.trim());
  }
  return json;
}

export async function exchangeCode(meta, { code, verifier, redirectUri, clientId }) {
  return postToken(meta, {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
    client_id: clientId,
  });
}

// ---- Token storage (server-side only) ----

export function getConnection() {
  return db.prepare('SELECT * FROM swiggy_connection WHERE id = 1').get() || null;
}

export function saveTokens(tokens, { clientId, connectedBy } = {}) {
  const existing = getConnection();
  const expiresAt = Date.now() + Number(tokens.expires_in || 0) * 1000;
  if (existing) {
    db.prepare(`UPDATE swiggy_connection
                SET access_token = ?, refresh_token = COALESCE(?, refresh_token), expires_at = ?,
                    client_id = COALESCE(?, client_id), connected_by = COALESCE(?, connected_by),
                    updated_at = datetime('now')
                WHERE id = 1`)
      .run(tokens.access_token, tokens.refresh_token ?? null, expiresAt, clientId ?? null, connectedBy ?? null);
  } else {
    db.prepare(`INSERT INTO swiggy_connection (id, client_id, access_token, refresh_token, expires_at, connected_by)
                VALUES (1, ?, ?, ?, ?, ?)`)
      .run(clientId ?? null, tokens.access_token, tokens.refresh_token ?? null, expiresAt, connectedBy ?? null);
  }
}

export function saveAddressId(addressId) {
  db.prepare(`UPDATE swiggy_connection SET address_id = ?, updated_at = datetime('now') WHERE id = 1`).run(addressId);
}

export function clearConnection() {
  db.prepare('DELETE FROM swiggy_connection WHERE id = 1').run();
}

// Returns a valid access token, refreshing it when 60 s or less remain.
// Returns null when Swiggy is not connected.
export async function getValidAccessToken() {
  const conn = getConnection();
  if (!conn?.access_token) return null;
  if (conn.expires_at && conn.expires_at - Date.now() > 60_000) return conn.access_token;
  if (!conn.refresh_token) return null;
  const tokens = await postToken(null, { grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  saveTokens(tokens);
  return tokens.access_token;
}
