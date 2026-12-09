import { createContext, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { reducer } from '../lib/cart.js';
import { useMenus } from './menus.jsx';

export { stepOf } from '../lib/cart.js';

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
      // Penyimpanan diblokir browser; keranjang tetap jalan selama halaman terbuka.
    }
  }, [items]);

  // Validasi ulang dengan katalog terbaru: buang menu yang tidak ada / tidak tersedia,
  // dan naikkan jumlah yang di bawah minimum.
  useEffect(() => {
    if (status !== 'ready') return;
    const removed = [];
    const valid = items.flatMap((item) => {
      const menu = bySlug[item.slug];
      if (!menu || menu.available === false) {
        removed.push(menu?.name ?? item.slug);
        return [];
      }
      return [{ ...item, quantity: Math.max(item.quantity, menu.minimumOrder) }];
    });
    const changed = valid.length !== items.length || valid.some((item, i) => item.quantity !== items[i].quantity);
    if (changed) dispatch({ type: 'replace', items: valid });
    if (removed.length) setNotice(`${removed.join(', ')} sedang tidak tersedia dan dihapus dari keranjang.`);
    // Sengaja hanya saat katalog berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      inc: (menu) => dispatch({ type: 'inc', menu }),
      dec: (menu) => dispatch({ type: 'dec', menu }),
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
