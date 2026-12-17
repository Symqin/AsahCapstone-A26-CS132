import { Link } from '../lib/router.jsx';
import { useCart } from '../store/cart.jsx';
import { useChat } from '../store/chat.jsx';
import StepBar from './StepBar.jsx';

// taglineShort: versi pendek untuk HP supaya header tetap satu baris.
export function Brand({ tagline, taglineShort }) {
  return (
    <Link to="/" className="brand" aria-label="Dee Kitchen, ke beranda">
      <img src="/images/logo-mark.png" alt="" width="46" height="46" />
      <span className="brand-text">
        <span className="brand-name">Dee Kitchen</span>
        {tagline && taglineShort ? (
          <>
            <span className="brand-tagline only-desktop">{tagline}</span>
            <span className="brand-tagline only-mobile">{taglineShort}</span>
          </>
        ) : tagline ? (
          <span className="brand-tagline">{tagline}</span>
        ) : null}
      </span>
    </Link>
  );
}

function CartButton() {
  const cart = useCart();
  return (
    <button type="button" className="cart-btn" onClick={cart.openPanel} aria-label={`Keranjang, ${cart.count} menu`}>
      <img src="/icons/keranjang.svg" alt="" width="20" height="20" />
      <span className="cart-btn-label">Keranjang</span>
      <span className="cart-badge">{cart.count}</span>
    </button>
  );
}

function ChatButton() {
  const chat = useChat();
  return (
    <button type="button" className="chat-btn" onClick={() => chat.openChat()} aria-label="Tanya Dee Bot" aria-haspopup="dialog">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M4 4.5h12v8.5H8.5L5 16v-3H4V4.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

const NAV = [
  { label: 'Menu', to: '/katalog' },
  { label: 'Cerita Dapur', to: '/#cerita-dapur' },
  { label: 'Cara Pesan', to: '/#cara-pesan' },
  { label: 'FAQ', to: '/#faq' },
  { label: 'Kontak', to: '/#kontak' },
];

export function SiteHeader({ path, tagline, taglineShort }) {
  return (
    <header className="site-header">
      <Brand tagline={tagline} taglineShort={taglineShort} />
      <nav className="site-nav" aria-label="Navigasi utama">
        {NAV.map((item) => (
          <a
            key={item.label}
            href={item.to}
            className={item.to === path ? 'is-active' : undefined}
            aria-current={item.to === path ? 'page' : undefined}
            onClick={(event) => {
              if (!item.to.startsWith('/#') || path !== '/') return;
              const target = document.getElementById(item.to.slice(2));
              if (target) {
                event.preventDefault();
                target.scrollIntoView({ behavior: 'smooth' });
              }
            }}
          >
            {item.label}
          </a>
        ))}
      </nav>
      <div className="header-actions">
        <ChatButton />
        <CartButton />
      </div>
    </header>
  );
}

export function FlowHeader({ step }) {
  return (
    <header className="site-header flow-header">
      <Link to="/katalog" className="back-link">
        ← Kembali ke menu
      </Link>
      <Brand />
      <StepBar current={step} />
    </header>
  );
}

export function SimpleHeader() {
  return (
    <header className="site-header simple-header">
      <Brand />
    </header>
  );
}
