import { useEffect, useRef, useState } from 'react';
import { nextDown, nextUp, normalizeQty } from '../lib/cart.js';
import { formatRupiah } from '../lib/format.js';
import { useScrollLock } from '../lib/scrollLock.js';
import { WA_NUMBER } from '../lib/whatsapp.js';
import { useCart } from '../store/cart.jsx';
import { useChat } from '../store/chat.jsx';
import { useMenus } from '../store/menus.jsx';
import Stepper from './Stepper.jsx';

const SARAN = ['Minimal order', 'Info pengantaran', 'Harga tumpeng'];

function usulanDari(msg) {
  if (msg.action?.type === 'add_to_cart' && msg.action.items?.length) return msg.action.items;
  return msg.recommendation?.items ?? [];
}

function UsulanKeranjang({ items, preselect, onDone }) {
  const { bySlug } = useMenus();
  const cart = useCart();
  const rows = items
    .map((item) => ({ menu: bySlug[item.slug], quantity: item.quantity }))
    .filter((row) => row.menu && row.menu.available !== false);
  const [state, setState] = useState(() =>
    Object.fromEntries(
      rows.map((row) => [row.menu.slug, { qty: normalizeQty(row.quantity, row.menu), picked: preselect || rows.length === 1 }]),
    ),
  );
  const [done, setDone] = useState(false);

  if (!rows.length) return null;

  const picked = rows.filter((row) => state[row.menu.slug]?.picked);
  const total = picked.reduce((sum, row) => sum + row.menu.price * state[row.menu.slug].qty, 0);
  const update = (slug, patch) => setState((prev) => ({ ...prev, [slug]: { ...prev[slug], ...patch } }));

  function masukkan() {
    cart.addMany(picked.map((row) => ({ menu: row.menu, quantity: state[row.menu.slug].qty })));
    setDone(true);
    onDone();
    cart.openPanel();
  }

  return (
    <div className="bot-reco">
      {rows.map(({ menu }) => {
        const { qty, picked: isPicked } = state[menu.slug];
        return (
          <div key={menu.slug} className={`bot-reco-item${isPicked ? ' is-picked' : ''}`}>
            {rows.length > 1 ? (
              <label className="bot-reco-pick">
                <input
                  type="checkbox"
                  className="bot-reco-check"
                  checked={isPicked}
                  onChange={(event) => update(menu.slug, { picked: event.target.checked })}
                  aria-label={`Pilih ${menu.name}`}
                  disabled={done}
                />
              </label>
            ) : null}
            {menu.imageUrl ? <img src={menu.imageUrl} alt="" /> : <span className="bot-reco-ph" />}
            <div className="bot-reco-info">
              <strong>{menu.name}</strong>
              <span>
                {qty} {menu.priceUnit} × {formatRupiah(menu.price)} = {formatRupiah(menu.price * qty)}
              </span>
              {!done ? (
                <Stepper
                  variant="light"
                  value={qty}
                  label={menu.name}
                  onInc={() => update(menu.slug, { qty: nextUp(qty, menu), picked: true })}
                  onDec={() => update(menu.slug, { qty: Math.max(menu.minimumOrder, nextDown(qty, menu)) })}
                  onSet={(quantity) => update(menu.slug, { qty: normalizeQty(quantity, menu), picked: true })}
                />
              ) : null}
            </div>
          </div>
        );
      })}
      <p className="bot-reco-note">
        {picked.length
          ? `Estimasi ${formatRupiah(total)}. `
          : 'Pilih menu yang mau dipesan. '}
        Minimal {rows[0].menu.minimumOrder} porsi per menu. Harga akhir dikonfirmasi pemilik.
      </p>
      <button type="button" className="btn btn-primary" onClick={masukkan} disabled={done || picked.length === 0}>
        {done ? 'Sudah masuk keranjang' : `Masukkan ${picked.length} menu ke keranjang`}
      </button>
    </div>
  );
}

export default function ChatPanel() {
  const chat = useChat();
  const listRef = useRef(null);
  const inputRef = useRef(null);
  // Di desktop Dee Bot hanya panel kecil (halaman tetap bisa digulir); di HP layar penuh.
  useScrollLock(chat.open && window.matchMedia('(max-width: 900px)').matches);

  useEffect(() => {
    if (!chat.open) return undefined;
    inputRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') chat.closeChat();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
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
              {usulanDari(msg).length ? (
                <UsulanKeranjang
                  items={usulanDari(msg)}
                  preselect={Boolean(msg.recommendation)}
                  onDone={chat.closeChat}
                />
              ) : null}
              {msg.action?.type === 'contact_owner' ? (
                <a className="btn btn-whatsapp btn-sm" href={`https://wa.me/${WA_NUMBER}`} target="_blank" rel="noopener noreferrer">
                  Hubungi pemilik di WhatsApp
                </a>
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
