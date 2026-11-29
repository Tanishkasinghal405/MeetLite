import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, setAccessToken, setSessionListeners } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSessionListeners({
      // Keep the same object when nothing changed, to avoid needless re-renders.
      onSession: (next) =>
        setUser((prev) =>
          prev && prev.id === next.id && prev.role === next.role && prev.name === next.name ? prev : next
        ),
      onExpired: () => setUser(null),
    });
    // Restores the session after a page reload using the refresh cookie.
    refreshSession()
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo(() => {
    const signIn = (data) => {
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    };
    return {
      user,
      loading,
      login: async (form) => signIn(await api.login(form)),
      register: async (form) => signIn(await api.register(form)),
      logout: async () => {
        await api.logout(); // if this fails, the session is still active, so stay signed in
        setAccessToken(null);
        setUser(null);
      },
    };
  }, [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
