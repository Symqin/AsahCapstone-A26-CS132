import { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { normalizeQty, reducer } from '../lib/cart.js';
import { useMenus } from './menus.jsx';

export { stepOf, nextUp, nextDown } from '../lib/cart.js';

const STORAGE_KEY = 'dk_cart_v1';
const CartContext = createContext(null);

function loadCart() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) => typeof item?.slug === 'string' && Number.isInteger(item.quantity) && item.quantity > 0);
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const { status, bySlug } = useMenus();
  const [items, dispatch] = useReducer(reducer, undefined, loadCart);
  const [panelOpen, setPanelOpen] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
    }
  }, [items]);

  useEffect(() => {
    if (status !== 'ready') return;
    const removed = [];
    let hilang = 0;
    const valid = items.flatMap((item) => {
      const menu = bySlug[item.slug];
      if (!menu) {
        hilang += 1;
        return [];
      }
      if (menu.available === false) {
        removed.push(menu.name);
        return [];
      }
      return [{ ...item, quantity: normalizeQty(item.quantity, menu) }];
    });
    const changed = valid.length !== items.length || valid.some((item, i) => item.quantity !== items[i].quantity);
    if (changed) dispatch({ type: 'replace', items: valid });
    // Menu yang sudah dihapus pemilik tidak punya nama lagi; jangan tampilkan slug mentah.
    const pesan = [];
    if (removed.length) pesan.push(`${removed.join(', ')} sedang tidak tersedia`);
    if (hilang) pesan.push(`${hilang} menu sudah tidak ada di katalog`);
    if (pesan.length) setNotice(`${pesan.join('; ')}, jadi dihapus dari keranjang.`);
  }, [status, bySlug]);

  const value = useMemo(() => {
    const lines = items
      .map((item) => {
        const menu = bySlug[item.slug];
        if (!menu) return null;
        return {
          slug: item.slug,
          menu,
          name: menu.name,
          unit: menu.priceUnit,
          quantity: item.quantity,
          unitPrice: menu.price,
          subtotal: menu.price * item.quantity,
        };
      })
      .filter(Boolean);
    const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
    const totalQty = lines.reduce((sum, line) => sum + line.quantity, 0);
    const qtyOf = (slug) => items.find((item) => item.slug === slug)?.quantity ?? 0;
    return {
      items,
      lines,
      total,
      totalQty,
      count: items.length,
      qtyOf,
      add: (menu) => dispatch({ type: 'add', menu }),
      addMany: (entries) => dispatch({ type: 'addMany', entries }),
      inc: (menu) => dispatch({ type: 'inc', menu }),
      dec: (menu) => dispatch({ type: 'dec', menu }),
      set: (menu, quantity) => dispatch({ type: 'set', menu, quantity }),
      remove: (slug) => dispatch({ type: 'remove', slug }),
      clear: () => dispatch({ type: 'clear' }),
      panelOpen,
      openPanel: () => setPanelOpen(true),
      closePanel: () => setPanelOpen(false),
      notice,
      clearNotice: () => setNotice(''),
    };
  }, [items, bySlug, panelOpen, notice]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart harus dipakai di dalam CartProvider');
  return context;
}
