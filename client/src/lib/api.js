// Small wrapper around fetch for talking to our backend.
//   api('/events/utsav-2026')                     -> GET
//   api('/auth/login', { method: 'POST', body })  -> POST JSON
// Adds the login token automatically and throws an Error with a readable
// message (and .status, .fields) when the server says no.
const TOKEN_KEY = 'ce_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// Tells the "No connection" banner whether the last request reached our server.
function netStatus(ok) {
  window.dispatchEvent(new CustomEvent('ce:net', { detail: ok }));
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    netStatus(false);
    const err = new Error('No connection. Check your internet and try again.');
    err.status = 0;
    throw err;
  }

  // A 502/503/504 here means the dev proxy or tunnel couldn't reach our server.
  netStatus(![502, 503, 504].includes(res.status));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Something went wrong (HTTP ${res.status})`);
    err.status = res.status;
    err.fields = data.fields || {};
    err.data = data;
    throw err;
  }
  return data;
}
