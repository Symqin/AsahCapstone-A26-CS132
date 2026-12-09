import { useEffect, useRef } from 'react';
import { formatRupiah } from '../lib/format.js';
import { navigate } from '../lib/router.jsx';
import { useCart } from '../store/cart.jsx';
import { useChat } from '../store/chat.jsx';
import Button from './Button.jsx';
import CartRow from './CartRow.jsx';

/** Keranjang sebagai panel melayang: kanan atas (desktop), bottom sheet (mobile). */
export default function CartPanel() {
  const cart = useCart();
  const chat = useChat();
  const panelRef = useRef(null);

  useEffect(() => {
    if (!cart.panelOpen) return undefined;
    const previous = document.activeElement;
    panelRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') cart.closePanel();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart.panelOpen]);

  if (!cart.panelOpen) return null;

  return (
    <div className="cart-layer">
      <button type="button" className="scrim" aria-label="Tutup keranjang" onClick={cart.closePanel} />
      <aside className="cart-panel" role="dialog" aria-modal="true" aria-labelledby="cart-title" tabIndex={-1} ref={panelRef}>
        <div className="cart-panel-head">
          <h2 id="cart-title">Keranjang</h2>
          <span>{cart.count} menu</span>
          <button type="button" className="icon-btn" aria-label="Tutup keranjang" onClick={cart.closePanel}>
            ✕
          </button>
        </div>

        {cart.notice ? (
          <p className="notice-inline" role="status">
            {cart.notice}{' '}
            <button type="button" className="link-muted" onClick={cart.clearNotice}>
              Tutup
            </button>
          </p>
        ) : null}

        {cart.lines.length === 0 ? (
          <div className="cart-empty">
            <p>Keranjang masih kosong. Pilih menu dulu di katalog.</p>
            <Button variant="outline" fullWidth to="/katalog" onClick={cart.closePanel}>
              Lihat menu
            </Button>
          </div>
        ) : (
          <>
            <ul className="cart-list">
              {cart.lines.map((line) => (
                <CartRow key={line.slug} line={line} />
              ))}
            </ul>
            <div className="cart-total">
              <span>Estimasi total</span>
              <strong>{formatRupiah(cart.total)}</strong>
            </div>
            <Button
              fullWidth
              onClick={() => {
                cart.closePanel();
                navigate('/detail-acara');
              }}
            >
              Lanjut isi detail acara →
            </Button>
          </>
        )}

        <p className="cart-note">
          Nasi box minimal 20 porsi. Tumpeng Mini, Rice Bowl Ayam Suwir, dan Sup Matahari bisa satuan. Ongkir dan total
          akhir dikonfirmasi pemilik.
        </p>
        <button
          type="button"
          className="cart-bot-hint"
          onClick={() => {
            cart.closePanel();
            chat.openChat();
          }}
        >
          <span className="bot-avatar">D</span>
          <span>Bingung hitung porsi? Tanya Dee Bot, rekomendasinya bisa langsung masuk keranjang.</span>
        </button>
      </aside>
    </div>
  );
}
