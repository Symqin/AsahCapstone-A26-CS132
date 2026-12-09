import { useChat } from '../store/chat.jsx';

/** Tombol Dee Bot melayang (kanan bawah); membuka popup, bukan pindah halaman. */
export default function DeeBotButton() {
  const chat = useChat();
  if (chat.open) return null;
  return (
    <button type="button" className="deebot-fab" onClick={() => chat.openChat()} aria-haspopup="dialog">
      <span className="bot-avatar">D</span>
      <span>Tanya Dee Bot</span>
    </button>
  );
}
