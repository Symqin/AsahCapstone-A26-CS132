import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMenus } from '../lib/api.js';

const MenusContext = createContext(null);

export function MenusProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', menus: [], error: null });

  const load = useCallback((signal) => {
    setState((prev) => ({ ...prev, status: 'loading', error: null }));
    getMenus(signal)
      .then((menus) => setState({ status: 'ready', menus, error: null }))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setState({ status: 'error', menus: [], error: error.message });
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const value = useMemo(() => {
    const bySlug = Object.fromEntries(state.menus.map((menu) => [menu.slug, menu]));
    return { ...state, bySlug, reload: () => load() };
  }, [state, load]);

  return <MenusContext.Provider value={value}>{children}</MenusContext.Provider>;
}

export function useMenus() {
  const context = useContext(MenusContext);
  if (!context) throw new Error('useMenus harus dipakai di dalam MenusProvider');
  return context;
}
