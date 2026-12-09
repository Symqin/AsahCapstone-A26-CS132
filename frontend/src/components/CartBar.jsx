import { formatRupiah } from '../lib/format.js';
import { useCart } from '../store/cart.jsx';

/** Bar melayang di bawah (desktop + mobile), muncul jika keranjang tidak kosong. */
export default function CartBar() {
  const cart = useCart();
  if (cart.count === 0 || cart.panelOpen) return null;
  return (
    <div className="cart-bar" role="region" aria-label="Ringkasan keranjang">
      <div>
        <span>
          {cart.count} menu · {cart.totalQty} item
        </span>
        <strong>{formatRupiah(cart.total)}</strong>
      </div>
      <button type="button" className="btn btn-primary" onClick={cart.openPanel}>
        Lihat keranjang
      </button>
    </div>
  );
}
