import { useState } from 'react';
import Button from '../components/Button.jsx';
import DeeBotButton from '../components/DeeBotButton.jsx';
import { SiteHeader } from '../components/Header.jsx';
import MenuCard from '../components/MenuCard.jsx';
import { useCart } from '../store/cart.jsx';
import { favoritDulu } from '../lib/menuOrder.js';
import { useMenus } from '../store/menus.jsx';

const FILTERS = [
  { label: 'Semua', value: '' },
  { label: 'Nasi Box', value: 'box' },
  { label: 'Tumpeng', value: 'tumpeng' },
  { label: 'Nasi Liwet', value: 'liwet' },
  { label: 'Rice Bowl & Bento', value: 'bowl' },
  { label: 'Lainnya', value: 'lain' },
];

export default function Katalog() {
  const { status, menus, error, reload } = useMenus();
  const cart = useCart();
  const [category, setCategory] = useState('');
  const urut = favoritDulu(menus);
  const shown = category ? urut.filter((menu) => menu.category === category) : urut;

  return (
    <div className="page has-cart-bar">
      <SiteHeader path="/katalog" tagline="katering rumahan" />
      <main className="katalog">
        <div className="katalog-head">
          <div>
            <p className="eyebrow">PAPAN MENU</p>
            <h1 className="section-title katalog-title">
              <span className="only-desktop">
                Pilih menu, <em>kumpulkan</em>
                <br />
                di keranjang.
              </span>
              <span className="only-mobile">
                Mau pesan <em>apa</em> hari ini?
              </span>
            </h1>
          </div>
          <p className="section-aside">
            <span className="only-desktop">Detail acara diisi sekali di akhir, untuk semua menu sekaligus.</span>
            <span className="only-mobile">Tambahkan beberapa menu ke keranjang, lalu isi detail acara sekali saja.</span>
          </p>
        </div>

        <div className="chips" role="group" aria-label="Filter kategori">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={`chip${category === filter.value ? ' is-active' : ''}`}
              aria-pressed={category === filter.value}
              onClick={() => setCategory(filter.value)}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {cart.notice ? (
          <p className="notice-inline" role="status">
            {cart.notice}{' '}
            <button type="button" className="link-muted" onClick={cart.clearNotice}>
              Tutup
            </button>
          </p>
        ) : null}

        {status === 'error' ? (
          <div className="state-box" role="alert">
            <p>{error}</p>
            <Button variant="outline" onClick={reload}>
              Coba lagi
            </Button>
          </div>
        ) : status === 'loading' ? (
          <div className="menu-grid" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="menu-card skeleton" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="state-box">
            <p>Belum ada menu di kategori ini.</p>
          </div>
        ) : (
          <div className="menu-grid">
            {shown.map((menu) => (
              <MenuCard key={menu.slug} menu={menu} />
            ))}
          </div>
        )}
      </main>
      <DeeBotButton />
    </div>
  );
}
