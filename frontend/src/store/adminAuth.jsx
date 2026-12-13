import { createContext, useContext, useMemo, useState } from 'react';
import { loginAdmin } from '../lib/adminApi.js';
import { clearAdminSession, readAdminSession, saveAdminSession } from '../lib/adminSession.js';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [session, setSession] = useState(() => readAdminSession());

  const value = useMemo(
    () => ({
      session,
      isAuthenticated: Boolean(session),
      async login(username, password) {
        const data = await loginAdmin({ username, password });
        const saved = saveAdminSession({ ...data, username });
        setSession(saved);
        return saved;
      },
      logout() {
        clearAdminSession();
        setSession(null);
      },
    }),
    [session],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error('useAdminAuth harus dipakai di dalam AdminAuthProvider.');
  return context;
}
