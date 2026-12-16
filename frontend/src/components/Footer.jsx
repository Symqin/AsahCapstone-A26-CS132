import { Link } from '../lib/router.jsx';
import { WA_NUMBER } from '../lib/whatsapp.js';
import { useChat } from '../store/chat.jsx';

export default function Footer() {
  const chat = useChat();
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div>
          <p className="footer-brand">Dee Kitchen</p>
          <p>Katering rumahan · homemade with love</p>
        </div>
        <div className="footer-cols">
          <div>
            <p className="footer-head">MENU</p>
            <Link to="/katalog">Nasi Box</Link>
            <Link to="/katalog">Tumpeng Mini</Link>
            <Link to="/katalog">Nasi Liwet</Link>
            <Link to="/katalog">Rice Bowl &amp; Bento</Link>
          </div>
          <div>
            <p className="footer-head">BANTUAN</p>
            <a href="/#cara-pesan">Cara pesan</a>
            <a href="/#faq">Pertanyaan umum</a>
            <button type="button" className="footer-link" onClick={() => chat.openChat()}>
              Dee Bot
            </button>
          </div>
          <div>
            <p className="footer-head">KONTAK</p>
            <a href={`https://wa.me/${WA_NUMBER}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
            <a href="https://instagram.com/dee_kitchen24" target="_blank" rel="noreferrer">
              Instagram
            </a>
            <a href="https://maps.app.goo.gl/zNDZxu8zsjiJnyMY9" target="_blank" rel="noreferrer">
              Lokasi dapur
            </a>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 Dee Kitchen</span>
        <a href="#top">Kembali ke atas ↑</a>
      </div>
    </footer>
  );
}
