import { useEffect, useRef } from 'react';
import { formatRupiah } from '../lib/format.js';
import { navigate } from '../lib/router.jsx';
import { useCart } from '../store/cart.jsx';
import { useChat } from '../store/chat.jsx';
import { useMenus } from '../store/menus.jsx';

const SARAN = ['Minimal order', 'Info pengantaran', 'Harga tumpeng'];

function Rekomendasi({ recommendation, onDone }) {
  const { bySlug } = useMenus();
  const cart = useCart();
  const items = recommendation.items ?? [];

  function masukkan() {
    for (const item of items) {
      const menu = bySlug[item.slug];
      if (!menu) continue;
      cart.add(menu);
      // Naikkan sampai jumlah yang disarankan, mengikuti kelipatan stepper.
      let qty = Math.max(menu.minimumOrder, cart.qtyOf(item.slug));
      const step = menu.minimumOrder >= 20 ? 5 : 1;
      while (qty < item.quantity) {
        cart.inc(menu);
        qty += step;
      }
    }
    onDone();
    cart.openPanel();
  }

  return (
    <div className="bot-reco">
      {items.map((item) => {
        const menu = bySlug[item.slug];
        return (
          <div key={item.slug} className="bot-reco-item">
            {menu?.imageUrl ? <img src={menu.imageUrl} alt="" /> : <span className="bot-reco-ph" />}
            <div>
              <strong>{item.name ?? menu?.name}</strong>
              <span>
                {item.quantity} {menu?.priceUnit ?? ''} × {formatRupiah(item.unitPrice ?? menu?.price ?? 0)} ={' '}
                {formatRupiah(item.subtotal ?? (menu?.price ?? 0) * item.quantity)}
              </span>
            </div>
          </div>
        );
      })}
      <p className="bot-reco-note">Estimasi {formatRupiah(recommendation.estimatedTotal ?? 0)}. Harga akhir dikonfirmasi pemilik.</p>
      <button type="button" className="btn btn-primary" onClick={masukkan}>
        Masukkan {items.length} menu ke keranjang
      </button>
    </div>
  );
}

/** Dee Bot sebagai popup: panel kanan bawah (desktop), layar penuh (mobile). */
export default function ChatPanel() {
  const chat = useChat();
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!chat.open) return undefined;
    inputRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') chat.closeChat();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [chat.messages, chat.sending, chat.open]);

  if (!chat.open) return null;

  return (
    <section className="chat-panel" role="dialog" aria-label="Dee Bot" aria-modal="false">
      <div className="chat-head">
        <span className="bot-avatar">D</span>
        <div>
          <p className="chat-name">Dee Bot</p>
          <p className="chat-sub">asisten AI · menu &amp; pemesanan</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Tutup Dee Bot" onClick={chat.closeChat}>
          ✕
        </button>
      </div>
      <div className="chat-log" ref={listRef} aria-live="polite">
        {chat.messages.map((msg, index) => (
          <div key={index} className={`bubble-row ${msg.role === 'user' ? 'from-user' : 'from-bot'}`}>
            <div className={`bubble${msg.isError ? ' is-error' : ''}`}>
              <p>{msg.text}</p>
              {msg.recommendation?.items?.length ? (
                <Rekomendasi recommendation={msg.recommendation} onDone={chat.closeChat} />
              ) : null}
              {msg.action?.type === 'open_order_form' ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    chat.closeChat();
                    navigate('/katalog');
                  }}
                >
                  Buka katalog
                </button>
              ) : null}
            </div>
          </div>
        ))}
        {chat.sending ? (
          <div className="bubble-row from-bot">
            <div className="bubble typing">Dee Bot sedang mengetik…</div>
          </div>
        ) : null}
      </div>
      <div className="chat-suggest">
        {SARAN.map((saran) => (
          <button key={saran} type="button" onClick={() => chat.send(saran)} disabled={chat.sending}>
            {saran}
          </button>
        ))}
      </div>
      <form
        className="chat-input"
        onSubmit={(event) => {
          event.preventDefault();
          chat.send(chat.draft);
        }}
      >
        <label htmlFor="chat-text" className="sr-only">
          Pertanyaan untuk Dee Bot
        </label>
        <input
          id="chat-text"
          ref={inputRef}
          value={chat.draft}
          onChange={(event) => chat.setDraft(event.target.value)}
          placeholder="Tulis pertanyaanmu…"
          maxLength={500}
          autoComplete="off"
        />
        <button type="submit" className="chat-send" aria-label="Kirim pertanyaan" disabled={chat.sending || !chat.draft.trim()}>
          <img src="/icons/kirim.svg" alt="" width="18" height="18" />
        </button>
      </form>
      <p className="chat-foot">Dee Bot hanya menjawab soal menu dan pemesanan Dee Kitchen.</p>
    </section>
  );
}
