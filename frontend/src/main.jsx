import React, { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1').replace(/\/$/, '');
const CART_STORAGE_KEY = 'dk_cart_v1';
const categoryFilters = [
  { label: 'Semua', value: '' },
  { label: 'Nasi Box', value: 'box' },
  { label: 'Tumpeng', value: 'tumpeng' },
  { label: 'Nasi Liwet', value: 'liwet' },
  { label: 'Rice Bowl & Bento', value: 'bowl' },
  { label: 'Lainnya', value: 'lain' },
];

function loadCart() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(saved)) return {};

    return Object.fromEntries(
      saved
        .filter((item) => typeof item?.slug === 'string' && Number.isInteger(item.quantity) && item.quantity > 0)
        .map((item) => [item.slug, item.quantity]),
    );
  } catch {
    return {};
  }
}

function formatRupiah(amount) {
  return `Rp${new Intl.NumberFormat('id-ID').format(amount)}`;
}

async function fetchMenus(signal) {
  const response = await fetch(`${API_BASE_URL}/menus`, { signal });
  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(body?.error?.message ?? 'Menu belum dapat dimuat. Coba lagi sebentar.');
  }

  if (!Array.isArray(body?.data)) {
    throw new Error('Format data menu dari server tidak sesuai.');
  }

  return body.data;
}

const routes = {
  '/': {
    eyebrow: 'Dee Kitchen',
    title: 'Masakan rumah, disajikan untuk acaramu.',
    description: 'Katering rumahan untuk nasi box, tumpeng mini, nasi liwet, dan rice bowl.',
    cta: 'Lihat katalog',
    target: '/katalog',
  },
  '/katalog': {
    eyebrow: 'Katalog',
    title: 'Pilih menu, kumpulkan di keranjang.',
    description: 'Halaman katalog sedang disiapkan. Data menu akan diambil dari Supabase melalui API backend.',
    cta: 'Buka keranjang',
    target: '/keranjang',
  },
  '/keranjang': {
    eyebrow: 'Keranjang',
    title: 'Keranjang pesananmu.',
    description: 'Fitur tambah menu dan perhitungan total akan segera tersedia di halaman ini.',
    cta: 'Isi detail acara',
    target: '/detail-acara',
  },
  '/detail-acara': {
    eyebrow: 'Detail acara',
    title: 'Ceritakan acara yang sedang kamu siapkan.',
    description: 'Form nama, nomor WhatsApp, tanggal, waktu, dan pilihan pengantaran akan ditempatkan di sini.',
    cta: 'Lihat cek & kirim',
    target: '/cek-kirim',
  },
  '/cek-kirim': {
    eyebrow: 'Cek & kirim',
    title: 'Tinjau pesanan sebelum dikirim.',
    description: 'Ringkasan pesanan dan generator pesan WhatsApp belum diaktifkan.',
    cta: 'Lihat halaman terkirim',
    target: '/terkirim',
  },
  '/terkirim': {
    eyebrow: 'Terkirim',
    title: 'Pesanan siap dikonfirmasi.',
    description: 'Halaman konfirmasi akhir akan menampilkan status setelah pesan diteruskan ke WhatsApp pemilik.',
    cta: 'Kembali ke beranda',
    target: '/',
  },
  '/dee-bot': {
    eyebrow: 'Dee Bot',
    title: 'Teman memilih menu untuk acaramu.',
    description: 'Chatbot sedang disiapkan. Endpoint chat dan layanan FastAPI belum aktif.',
    cta: 'Lihat katalog',
    target: '/katalog',
  },
};

function goTo(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function LinkButton({ children, href, variant = 'outline' }) {
  return (
    <button className={`button button-${variant}`} onClick={() => goTo(href)} type="button">
      {children}
    </button>
  );
}

function Header({ path }) {
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    const updateCartCount = () => {
      const cart = loadCart();
      setCartCount(Object.keys(cart).length);
    };

    updateCartCount();
    window.addEventListener('storage', updateCartCount);
    window.addEventListener('dee-kitchen-cart-change', updateCartCount);
    return () => {
      window.removeEventListener('storage', updateCartCount);
      window.removeEventListener('dee-kitchen-cart-change', updateCartCount);
    };
  }, []);

  return (
    <>
      <div className="notice">Pre-order minimal H-2 · Diantar tim Dee Kitchen atau kurir online · Konfirmasi lewat WhatsApp</div>
      <header className="site-header">
        <button className="brand" onClick={() => goTo('/')} type="button" aria-label="Kembali ke beranda">
          <img src="/images/logo-mark.png" alt="" />
          <span>Dee Kitchen<small>homemade with love</small></span>
        </button>
        <nav aria-label="Navigasi utama">
          <button className={path === '/katalog' ? 'active' : ''} onClick={() => goTo('/katalog')} type="button">Menu</button>
          <button onClick={() => goTo('/#cerita')} type="button">Cerita Dapur</button>
          <button onClick={() => goTo('/detail-acara')} type="button">Cara Pesan</button>
          <button onClick={() => goTo('/dee-bot')} type="button">Dee Bot</button>
        </nav>
        <button className="cart-link" onClick={() => goTo('/keranjang')} type="button">
          Keranjang <b>{cartCount}</b>
        </button>
      </header>
    </>
  );
}

function MenuCard({ menu, quantity, onAdd, onIncrement, onDecrement }) {
  const step = menu.minimumOrder >= 20 ? 5 : 1;

  return (
    <article className={`menu-card${quantity > 0 ? ' menu-card-selected' : ''}${!menu.available ? ' menu-card-unavailable' : ''}`}>
      <div className="menu-image-wrap">
        {menu.imageUrl ? (
          <img
            alt={menu.name}
            className="menu-image"
            loading="lazy"
            onError={(event) => { event.currentTarget.hidden = true; }}
            src={menu.imageUrl}
          />
        ) : (
          <div aria-label="Foto belum tersedia" className="menu-image-placeholder" role="img">
            <span>Foto menu</span>
          </div>
        )}
        {menu.isPopular && <span className="popular-badge">Favorit</span>}
        {!menu.available && <span className="unavailable-badge">Tidak tersedia</span>}
      </div>
      <div className="menu-card-content">
        <h2>{menu.name}</h2>
        <p className="menu-description">{menu.description}</p>
        <div className="menu-card-footer">
          <div>
            <strong className="menu-price">{formatRupiah(menu.price)} / {menu.priceUnit}</strong>
            <span className="menu-minimum">{menu.minimumOrder > 1 ? `min. ${menu.minimumOrder} ${menu.priceUnit}` : 'bisa satuan'}</span>
          </div>
          {quantity === 0 ? (
            <button className="add-button" disabled={!menu.available} onClick={() => onAdd(menu)} type="button">
              + Tambah
            </button>
          ) : (
            <div aria-label={`Jumlah ${menu.name}`} className="stepper stepper-dark">
              <button aria-label={`Kurangi ${menu.name}`} onClick={() => onDecrement(menu, step)} type="button">−</button>
              <span aria-live="polite">{quantity}</span>
              <button aria-label={`Tambah ${menu.name}`} onClick={() => onIncrement(menu, step)} type="button">+</button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function CartItem({ menu, quantity, onIncrement, onDecrement, onRemove }) {
  const step = menu.minimumOrder >= 20 ? 5 : 1;

  return (
    <li className="cart-item">
      {menu.imageUrl ? (
        <img alt="" className="cart-item-image" loading="lazy" src={menu.imageUrl} />
      ) : (
        <div aria-hidden="true" className="cart-item-image cart-item-image-empty">D</div>
      )}
      <div className="cart-item-main">
        <div className="cart-item-heading">
          <h3>{menu.name}</h3>
          <strong>{formatRupiah(menu.price * quantity)}</strong>
        </div>
        <div className="cart-item-controls">
          <div aria-label={`Jumlah ${menu.name} di keranjang`} className="stepper stepper-light">
            <button aria-label={`Kurangi ${menu.name}`} onClick={() => onDecrement(menu, step)} type="button">−</button>
            <span aria-live="polite">{quantity}</span>
            <button aria-label={`Tambah ${menu.name}`} onClick={() => onIncrement(menu, step)} type="button">+</button>
          </div>
          <button className="remove-button" onClick={() => onRemove(menu.slug)} type="button">Hapus</button>
        </div>
      </div>
    </li>
  );
}

function CatalogPage({ cart, setCart }) {
  const [menus, setMenus] = useState([]);
  const [activeCategory, setActiveCategory] = useState('');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadCatalog(signal) {
    setStatus('loading');
    setError('');
    try {
      const nextMenus = await fetchMenus(signal);
      setMenus(nextMenus);
      setStatus('success');
    } catch (loadError) {
      if (loadError.name === 'AbortError') return;
      setError(loadError.message);
      setStatus('error');
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (status !== 'success') return;

    const availableMenus = new Map(menus.map((menu) => [menu.slug, menu]));
    setCart((currentCart) => {
      const nextCart = Object.fromEntries(
        Object.entries(currentCart).filter(([slug]) => availableMenus.get(slug)?.available),
      );
      const changed = Object.keys(nextCart).length !== Object.keys(currentCart).length;
      if (changed) setNotice('Menu yang tidak tersedia sudah dihapus dari keranjang.');
      return changed ? nextCart : currentCart;
    });
  }, [menus, setCart, status]);

  function updateQuantity(menu, nextQuantity) {
    setCart((currentCart) => {
      const updatedCart = { ...currentCart };
      if (nextQuantity <= 0) delete updatedCart[menu.slug];
      else updatedCart[menu.slug] = nextQuantity;
      return updatedCart;
    });
  }

  function addMenu(menu) {
    updateQuantity(menu, menu.minimumOrder);
  }

  function incrementMenu(menu, step) {
    updateQuantity(menu, (cart[menu.slug] ?? 0) + step);
  }

  function decrementMenu(menu, step) {
    const nextQuantity = (cart[menu.slug] ?? 0) - step;
    updateQuantity(menu, nextQuantity < menu.minimumOrder ? 0 : nextQuantity);
  }

  const visibleMenus = menus
    .filter((menu) => !activeCategory || menu.category === activeCategory)
    .sort((first, second) => first.sortOrder - second.sortOrder || first.slug.localeCompare(second.slug));
  const menuBySlug = new Map(menus.map((menu) => [menu.slug, menu]));
  const cartEntries = Object.entries(cart)
    .map(([slug, quantity]) => ({ menu: menuBySlug.get(slug), quantity }))
    .filter((item) => item.menu?.available);
  const total = cartEntries.reduce((sum, item) => sum + item.menu.price * item.quantity, 0);

  return (
    <main className="catalog-layout">
      <section aria-labelledby="catalog-title" className="catalog-main">
        <div className="catalog-heading">
          <div>
            <p className="eyebrow">Papan menu</p>
            <h1 id="catalog-title">Pilih menu, <em>kumpulkan</em> di keranjang.</h1>
          </div>
          <p>Detail acara diisi sekali di akhir,<br />untuk semua menu sekaligus.</p>
        </div>

        <div aria-label="Filter kategori menu" className="category-filters" role="group">
          {categoryFilters.map((filter) => (
            <button
              aria-pressed={activeCategory === filter.value}
              className={activeCategory === filter.value ? 'category-filter category-filter-active' : 'category-filter'}
              key={filter.value || 'all'}
              onClick={() => setActiveCategory(filter.value)}
              type="button"
            >
              {filter.label}
            </button>
          ))}
        </div>

        {notice && <p className="catalog-notice" role="status">{notice}</p>}
        {status === 'loading' && <div aria-live="polite" className="catalog-state">Memuat menu dari katalog...</div>}
        {status === 'error' && (
          <div className="catalog-state catalog-error" role="alert">
            <p>{error}</p>
            <button className="add-button" onClick={() => loadCatalog()} type="button">Coba lagi</button>
          </div>
        )}
        {status === 'success' && visibleMenus.length === 0 && (
          <div className="catalog-state">Belum ada menu untuk kategori ini.</div>
        )}
        {status === 'success' && visibleMenus.length > 0 && (
          <div className="menu-grid">
            {visibleMenus.map((menu) => (
              <MenuCard
                key={menu.slug}
                menu={menu}
                onAdd={addMenu}
                onDecrement={decrementMenu}
                onIncrement={incrementMenu}
                quantity={cart[menu.slug] ?? 0}
              />
            ))}
          </div>
        )}
      </section>

      <aside aria-labelledby="cart-title" className="cart-panel">
        <div className="cart-panel-heading">
          <h2 id="cart-title">Keranjang</h2>
          <span>{cartEntries.length} menu</span>
        </div>
        {cartEntries.length === 0 ? (
          <p className="cart-empty">Belum ada menu dipilih. Tambahkan menu untuk mulai menyusun pesanan.</p>
        ) : (
          <ul className="cart-list">
            {cartEntries.map(({ menu, quantity }) => (
              <CartItem
                key={menu.slug}
                menu={menu}
                onDecrement={decrementMenu}
                onIncrement={incrementMenu}
                onRemove={(slug) => setCart((currentCart) => {
                  const nextCart = { ...currentCart };
                  delete nextCart[slug];
                  return nextCart;
                })}
                quantity={quantity}
              />
            ))}
          </ul>
        )}
        <div className="cart-total">
          <span>Estimasi total</span>
          <strong>{formatRupiah(total)}</strong>
        </div>
        <button className="checkout-button" disabled={cartEntries.length === 0} onClick={() => goTo('/detail-acara')} type="button">
          Lanjut isi detail acara <span aria-hidden="true">→</span>
        </button>
        <p className="cart-footnote">Harga mengikuti katalog. Ongkir dan total akhir dikonfirmasi pemilik.</p>
        <div className="cart-help"><span className="bot-mark">D</span><p>Bingung hitung porsi? Tanya Dee Bot, rekomendasinya bisa langsung masuk keranjang.</p></div>
      </aside>
    </main>
  );
}

function PlaceholderPage({ page }) {
  return (
    <main className="placeholder">
      <div className="placeholder-copy">
        <p className="eyebrow">{page.eyebrow}</p>
        <h1>{page.title}</h1>
        <p className="description">{page.description}</p>
        <div className="actions">
          <LinkButton href={page.target} variant="primary">{page.cta} <span aria-hidden="true">→</span></LinkButton>
          <LinkButton href="/">Kembali ke beranda</LinkButton>
        </div>
      </div>
      <aside className="route-card" aria-label="Status halaman">
        <span className="route-mark">D</span>
        <p>Halaman ini sudah memiliki tujuan navigasi dan siap diganti dengan implementasi fitur berikutnya.</p>
        <code>{window.location.pathname}</code>
      </aside>
    </main>
  );
}

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [cart, setCart] = useState(loadCart);

  useEffect(() => {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(
      Object.entries(cart).map(([slug, quantity]) => ({ slug, quantity })),
    ));
    window.dispatchEvent(new Event('dee-kitchen-cart-change'));
  }, [cart]);

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const page = routes[path] ?? {
    eyebrow: 'Halaman tidak ditemukan',
    title: 'Sepertinya kamu tersesat di dapur.',
    description: 'Alamat yang dibuka belum tersedia di prototipe ini.',
    cta: 'Kembali ke beranda',
    target: '/',
  };

  return (
    <div className="app-shell">
      <Header path={path} />
      {path === '/katalog' ? <CatalogPage cart={cart} setCart={setCart} /> : <PlaceholderPage page={page} />}
      <button className="bot-fab" onClick={() => goTo('/dee-bot')} type="button">
        <span className="bot-mark">D</span> Tanya Dee Bot
      </button>
      <footer><strong>Dee Kitchen</strong><span>Katering rumahan · homemade with love</span></footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
