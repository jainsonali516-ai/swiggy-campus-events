// Who is logged in, shared with every screen through React context.
//   const { user, login, signup, logout } = useAuth();
// Route protection lives in components/RequireRole.jsx.
import { createContext, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  // On app start: if we have a saved token, ask the server who we are
  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const d = await api('/auth/login', { method: 'POST', body: { email, password } });
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }

  async function signup(fields) {
    const d = await api('/auth/signup', { method: 'POST', body: fields });
    tokenStore.set(d.token);
    setUser(d.user);
    return d.user;
  }

  function logout() {
    tokenStore.clear();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

// Where each role lands after logging in
export function homePathFor(role) {
  if (role === 'vendor') return '/vendor';
  if (role === 'organiser') return '/organiser';
  if (role === 'swiggy') return '/partner'; // Swiggy team
  return '/'; // students: "/" sends them to the current event page
}

// How each role is named on screen
export const ROLE_LABEL = { student: 'student', vendor: 'stall owner', organiser: 'organiser', swiggy: 'Swiggy team' };
