import { formatRupiah } from '../lib/format.js';
import { useCart } from '../store/cart.jsx';
import Stepper from './Stepper.jsx';

/** CartRow Figma: foto 56px, nama, subtotal, stepper light, link Hapus. */
export default function CartRow({ line }) {
  const cart = useCart();
  return (
    <li className="cart-row">
      <div className="cart-row-photo">{line.menu.imageUrl ? <img src={line.menu.imageUrl} alt="" /> : null}</div>
      <div className="cart-row-body">
        <div className="cart-row-top">
          <span>{line.name}</span>
          <span>{formatRupiah(line.subtotal)}</span>
        </div>
        <div className="cart-row-bottom">
          <Stepper
            variant="light"
            value={line.quantity}
            label={line.name}
            onInc={() => cart.inc(line.menu)}
            onDec={() => cart.dec(line.menu)}
          />
          <button type="button" className="link-muted" onClick={() => cart.remove(line.slug)}>
            Hapus
          </button>
        </div>
      </div>
    </li>
  );
}
