import { useEffect } from 'react';
import CartBar from './components/CartBar.jsx';
import CartPanel from './components/CartPanel.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import { useLocation } from './lib/router.jsx';
import Beranda from './pages/Beranda.jsx';
import DetailAcara from './pages/DetailAcara.jsx';
import Katalog from './pages/Katalog.jsx';
import Terkirim from './pages/Terkirim.jsx';
import { CartProvider } from './store/cart.jsx';
import { ChatProvider, useChat } from './store/chat.jsx';
import { MenusProvider } from './store/menus.jsx';

const ROUTES = {
  '/': { page: Beranda, title: 'Dee Kitchen – Katering rumahan', cartBar: true },
  '/katalog': { page: Katalog, title: 'Katalog menu – Dee Kitchen', cartBar: true },
  '/detail-acara': { page: DetailAcara, title: 'Detail acara – Dee Kitchen', cartBar: false },
  '/terkirim': { page: Terkirim, title: 'Pesanan terkirim – Dee Kitchen', cartBar: false },
};

function Routes() {
  const { path } = useLocation();
  const route = ROUTES[path] ?? ROUTES['/'];
  const Page = route.page;
  const chat = useChat();

  // Tautan lama /dee-bot?pesan=... tetap jalan: buka beranda lalu munculkan popup.
  useEffect(() => {
    if (path !== '/dee-bot') return;
    const pesan = new URLSearchParams(window.location.search).get('pesan') ?? undefined;
    window.history.replaceState({}, '', '/');
    chat.openChat(pesan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  useEffect(() => {
    document.title = route.title;
  }, [route]);

  return (
    <>
      <Page />
      {route.cartBar ? <CartBar /> : null}
      <CartPanel />
      <ChatPanel />
    </>
  );
}

export default function App() {
  return (
    <MenusProvider>
      <CartProvider>
        <ChatProvider>
          <Routes />
        </ChatProvider>
      </CartProvider>
    </MenusProvider>
  );
}
