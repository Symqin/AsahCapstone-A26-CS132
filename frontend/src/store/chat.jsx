import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getChatHistory, sendChat } from '../lib/api.js';
import { fromApiMessage } from '../lib/chat.js';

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

function writeSession(sessionId) {
  try {
    if (sessionId) window.localStorage.setItem(SESSION_KEY, sessionId);
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
  }
}

export function ChatProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState([SAPAAN]);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const restorePromiseRef = useRef(null);

  function ensureHistoryRestored() {
    if (restorePromiseRef.current) return restorePromiseRef.current;
    const sessionId = readSession();
    if (!sessionId) {
      restorePromiseRef.current = Promise.resolve();
      return restorePromiseRef.current;
    }
    restorePromiseRef.current = getChatHistory(sessionId)
      .then((data) => {
        const history = (data?.messages ?? []).map(fromApiMessage);
        if (history.length) setMessages((prev) => [SAPAAN, ...history, ...prev.slice(1)]);
      })
      .catch((error) => {
        if (error.code === 'SESSION_NOT_FOUND' && readSession() === sessionId) {
          writeSession(null);
        }
      });
    return restorePromiseRef.current;
  }

  useEffect(() => {
    if (open) void ensureHistoryRestored();
  }, [open]);

  async function ask(message) {
    try {
      return await sendChat({ message, sessionId: readSession() });
    } catch (error) {
      if (error.code !== 'SESSION_NOT_FOUND') throw error;
      writeSession(null);
      setMessages([SAPAAN, { role: 'user', text: message }]);
      return sendChat({ message });
    }
  }

  async function send(text) {
    const message = text.trim();
    if (!message || sendingRef.current) return;
    sendingRef.current = true;
    setMessages((prev) => [...prev, { role: 'user', text: message }]);
    setDraft('');
    setSending(true);
    try {
      await ensureHistoryRestored();
      const data = await ask(message);
      if (data.sessionId) writeSession(data.sessionId);
      setMessages((prev) => [...prev, fromApiMessage({ role: 'assistant', ...data })]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: error.status === 503 ? TIDAK_TERSEDIA : error.message, isError: true },
      ]);
      setDraft(message);
    } finally {
      sendingRef.current = false;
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
      openChat: (prefill, { autoSend = false } = {}) => {
        setOpen(true);
        if (typeof prefill !== 'string' || !prefill.trim()) return;
        if (autoSend && !sendingRef.current) {
          void send(prefill);
        } else {
          setDraft(prefill);
        }
      },
      closeChat: () => setOpen(false),
    }),
    [open, draft, messages, sending],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat harus dipakai di dalam ChatProvider');
  return context;
}
