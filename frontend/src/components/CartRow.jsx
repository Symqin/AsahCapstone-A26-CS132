import { formatRupiah } from '../lib/format.js';
import { useCart } from '../store/cart.jsx';
import Stepper from './Stepper.jsx';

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
            onSet={(quantity) => cart.set(line.menu, quantity)}
          />
          <button type="button" className="link-muted" onClick={() => cart.remove(line.slug)}>
            Hapus
          </button>
        </div>
      </div>
    </li>
  );
}
