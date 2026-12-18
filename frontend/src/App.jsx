import { useEffect } from 'react';
import CartBar from './components/CartBar.jsx';
import CartPanel from './components/CartPanel.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import { useLocation } from './lib/router.jsx';
import AdminMasuk from './pages/AdminMasuk.jsx';
import AdminMenu from './pages/AdminMenu.jsx';
import Beranda from './pages/Beranda.jsx';
import DetailAcara from './pages/DetailAcara.jsx';
import Katalog from './pages/Katalog.jsx';
import Terkirim from './pages/Terkirim.jsx';
import { AdminAuthProvider } from './store/adminAuth.jsx';
import { CartProvider } from './store/cart.jsx';
import { ChatProvider, useChat } from './store/chat.jsx';
import { MenusProvider } from './store/menus.jsx';

const ROUTES = {
  '/': { page: Beranda, title: 'Dee Kitchen – Katering rumahan', cartBar: true },
  '/katalog': { page: Katalog, title: 'Katalog menu – Dee Kitchen', cartBar: true },
  '/detail-acara': { page: DetailAcara, title: 'Detail acara – Dee Kitchen', cartBar: false },
  '/terkirim': { page: Terkirim, title: 'Pesanan terkirim – Dee Kitchen', cartBar: false },
  '/admin': { page: AdminMasuk, title: 'Masuk admin – Dee Kitchen', cartBar: false },
  '/admin/menu': { page: AdminMenu, title: 'Kelola menu – Dee Kitchen', cartBar: false },
};

function Routes() {
  const { path } = useLocation();
  // Path admin yang tidak dikenal diarahkan ke halaman masuk admin, bukan ke Beranda.
  const route = ROUTES[path] ?? (path.startsWith('/admin') ? ROUTES['/admin'] : ROUTES['/']);
  const Page = route.page;
  const chat = useChat();
  const isAdmin = path.startsWith('/admin');

  useEffect(() => {
    if (path !== '/dee-bot') return;
    const pesan = new URLSearchParams(window.location.search).get('pesan') ?? undefined;
    window.history.replaceState({}, '', '/');
    chat.openChat(pesan);
  }, [path]);

  useEffect(() => {
    document.title = route.title;
  }, [route]);

  return (
    <>
      <Page />
      {!isAdmin && route.cartBar ? <CartBar /> : null}
      {!isAdmin ? <CartPanel /> : null}
      {!isAdmin ? <ChatPanel /> : null}
    </>
  );
}

export default function App() {
  return (
    <AdminAuthProvider>
      <MenusProvider>
        <CartProvider>
          <ChatProvider>
            <Routes />
          </ChatProvider>
        </CartProvider>
      </MenusProvider>
    </AdminAuthProvider>
  );
}
