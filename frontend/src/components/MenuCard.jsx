import { hargaSatuan, keteranganMinimum } from '../lib/format.js';
import { useCart } from '../store/cart.jsx';
import Stepper from './Stepper.jsx';

export default function MenuCard({ menu }) {
  const cart = useCart();
  const qty = cart.qtyOf(menu.slug);

  return (
    <article className={`menu-card${qty > 0 ? ' is-selected' : ''}`}>
      <div className="menu-card-photo">
        {menu.imageUrl ? <img src={menu.imageUrl} alt={menu.name} loading="lazy" /> : null}
      </div>
      <div className="menu-card-body">
        <h3>{menu.name}</h3>
        <p className="menu-card-desc">{menu.description}</p>
        <div className="menu-card-foot">
          <div className="menu-card-price">
            <strong>{hargaSatuan(menu)}</strong>
            <span>{keteranganMinimum(menu)}</span>
          </div>
          {qty > 0 ? (
            <Stepper
              variant="dark"
              value={qty}
              label={menu.name}
              onInc={() => cart.inc(menu)}
              onDec={() => cart.dec(menu)}
              onSet={(quantity) => cart.set(menu, quantity)}
            />
          ) : (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => cart.add(menu)}>
              + Tambah
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
