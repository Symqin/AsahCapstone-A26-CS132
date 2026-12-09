import { createContext, useContext, useMemo, useState } from 'react';
import { sendChat } from '../lib/api.js';

const SESSION_KEY = 'dk_chat_session_v1';
const SAPAAN = { role: 'assistant', text: 'Halo! Mau siapkan acara apa? Aku bisa bantu pilih menu dan hitung porsi.' };
const TIDAK_TERSEDIA =
  'Dee Bot sedang tidak tersedia. Coba lagi nanti, atau langsung lihat katalog dan tanya pemilik lewat WhatsApp.';

const ChatContext = createContext(null);

function readSession() {
  try {
    return window.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

/** State Dee Bot: popup terbuka/tertutup, draf pesan, dan riwayat selama halaman terbuka. */
export function ChatProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([SAPAAN]);
  const [sending, setSending] = useState(false);

  async function send(text) {
    const message = text.trim();
    if (!message || sending) return;
    setMessages((prev) => [...prev, { role: 'user', text: message }]);
    setDraft('');
    setSending(true);
    try {
      const data = await sendChat({ message, sessionId: readSession() });
      try {
        if (data.sessionId) window.localStorage.setItem(SESSION_KEY, data.sessionId);
      } catch {
        // abaikan
      }
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.reply, recommendation: data.recommendation, action: data.action },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: error.status === 503 ? TIDAK_TERSEDIA : error.message, isError: true },
      ]);
      setDraft(message);
    } finally {
      setSending(false);
    }
  }

  const value = useMemo(
    () => ({
      open,
      draft,
      setDraft,
      messages,
      sending,
      send,
      openChat: (prefill) => {
        if (typeof prefill === 'string') setDraft(prefill);
        setOpen(true);
      },
      closeChat: () => setOpen(false),
    }),
    // send memakai state terbaru lewat setter; cukup dihitung ulang saat state berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, draft, messages, sending],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat harus dipakai di dalam ChatProvider');
  return context;
}
