import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../services/api.js';

const AuthContext = createContext(null);
const TOKEN_KEY = 'mybestresort.admin-token.v1';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => window.sessionStorage.getItem(TOKEN_KEY) || '');
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(Boolean(window.sessionStorage.getItem(TOKEN_KEY)));

  useEffect(() => {
    let active = true;
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    apiRequest('/auth/me', { token })
      .then((response) => { if (active) setAdmin(response.admin || null); })
      .catch(() => {
        window.sessionStorage.removeItem(TOKEN_KEY);
        if (active) { setToken(''); setAdmin(null); }
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [token]);

  const login = useCallback(async (email, password) => {
    const response = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (!response?.token || !response?.admin) throw new Error('Login response did not include an admin token.');
    window.sessionStorage.setItem(TOKEN_KEY, response.token);
    setAdmin(response.admin);
    setToken(response.token);
    return response.admin;
  }, []);

  const logout = useCallback(() => {
    window.sessionStorage.removeItem(TOKEN_KEY);
    setToken('');
    setAdmin(null);
  }, []);

  const value = useMemo(() => ({ token, admin, loading, login, logout }), [token, admin, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
