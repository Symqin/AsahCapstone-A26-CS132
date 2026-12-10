import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import express from 'express';
import { ApiError } from '../src/lib/ApiError.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { rateLimit } from '../src/middleware/rateLimit.js';
import { createChatRouter } from '../src/routes/chat.js';
import { toPublicAction } from '../src/chat/mapper.js';

const SESSION = '9b46e8bb-97de-41f5-b7ae-99cb453a71e8';
const NEW_SESSION = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

const MENUS = [
  { slug: 'nasi-liwet-solo', name: 'Paket Nasi Liwet Solo', category: 'liwet', description: 'Nasi gurih', price: 25000, unit: 'porsi', min_qty: 20, is_available: true, sort_order: 1 },
  { slug: 'tumpeng-mini', name: 'Tumpeng Mini', category: 'tumpeng', description: 'Nasi kuning', price: 40000, unit: 'porsi', min_qty: 20, is_available: false, sort_order: 4 },
];

function fakeStore() {
  const store = {
    sessions: new Set([SESSION]),
    messages: [
      { id: 'm1', role: 'user', content: 'halo', intent: null, confidence: null, route: null, action: null, recommendation: null, degraded: false, created_at: '2026-12-10T03:00:00.000+00:00' },
      { id: 'm2', role: 'assistant', content: 'Halo, Kak!', intent: 'sapaan', confidence: '0.990', route: 'template', action: null, recommendation: null, degraded: false, created_at: '2026-12-10T03:00:00.001+00:00' },
    ],
    saved: [],
    async listMenus() { return MENUS; },
    async findActiveSession(id) { return store.sessions.has(id) ? { id } : null; },
    async createSession() { store.sessions.add(NEW_SESSION); return { id: NEW_SESSION }; },
    async deleteSession(id) { store.sessions.delete(id); },
    async latestMessages(_id, limit) { return store.messages.slice(-limit); },
    async saveExchange(sessionId, user, assistant) {
      store.saved.push({ sessionId, user, assistant });
      return { id: 'a-new', role: 'assistant', created_at: '2026-12-10T04:00:00.001+00:00' };
    },
  };
  return store;
}

const ML_ORDER = {
  reply: 'Siap, Kak. Cek jumlahnya lalu masukkan ke keranjang ya.',
  intent: 'pemesanan',
  confidence: 0.93,
  route: 'rule',
  action: 'add_to_cart',
  recommendation: null,
  cartSuggestions: [
    { slug: 'nasi-liwet-solo', qty: 50 },
    { slug: 'tumpeng-mini', qty: 20 },
    { slug: 'menu-hantu', qty: 20 },
  ],
  degraded: false,
  latency_ms: 4,
};

let server;
let baseUrl;
let store;
let mlCalls;
let mlReply;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/chat', (req, res, next) =>
    createChatRouter({
      store,
      askMl: async (payload) => {
        mlCalls.push(payload);
        if (mlReply instanceof Error) throw mlReply;
        return mlReply;
      },
      chatLimiter: (_q, _s, n) => n(),
      historyLimiter: (_q, _s, n) => n(),
    })(req, res, next),
  );
  app.use(errorHandler);
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  store = fakeStore();
  mlCalls = [];
  mlReply = ML_ORDER;
});

async function post(body) {
  const res = await fetch(`${baseUrl}/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function get(path) {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
}

describe('POST /chat', () => {
  it('tanpa sessionId membuat sesi baru dan tidak mengirim history', async () => {
    const { status, body } = await post({ message: '  mau pesan 50 nasi liwet  ' });
    assert.equal(status, 200);
    assert.equal(body.data.sessionId, NEW_SESSION);
    assert.equal(body.data.messageId, 'a-new');
    assert.deepEqual(mlCalls[0].history, []);
    assert.equal(mlCalls[0].message, 'mau pesan 50 nasi liwet');
    assert.equal(store.saved[0].user, 'mau pesan 50 nasi liwet');
  });

  it('mengirim katalog lengkap dengan category ke ml-service', async () => {
    await post({ message: 'halo' });
    assert.deepEqual(mlCalls[0].menuContext[1], {
      slug: 'tumpeng-mini', name: 'Tumpeng Mini', price: 40000, price_unit: 'porsi',
      minimum_order: 20, description: 'Nasi kuning', available: false, category: 'tumpeng',
    });
  });

  it('add_to_cart jadi objek publik; slug tidak dikenal atau tidak tersedia dibuang', async () => {
    const { body } = await post({ message: 'mau pesan' });
    assert.deepEqual(body.data.action, { type: 'add_to_cart', items: [{ slug: 'nasi-liwet-solo', quantity: 50 }] });
    assert.deepEqual(store.saved[0].assistant.action, body.data.action);
  });

  it('sesi lama: memakai 10 pesan terakhir sebagai history', async () => {
    mlReply = { ...ML_ORDER, action: null, cartSuggestions: null, intent: 'sapaan', route: 'template' };
    const { status, body } = await post({ sessionId: SESSION, message: 'halo lagi' });
    assert.equal(status, 200);
    assert.equal(body.data.sessionId, SESSION);
    assert.equal(body.data.action, null);
    assert.deepEqual(mlCalls[0].history, [
      { role: 'user', content: 'halo' },
      { role: 'assistant', content: 'Halo, Kak!' },
    ]);
  });

  it('sesi tidak dikenal atau kedaluwarsa: 404 tanpa memanggil ml-service', async () => {
    const { status, body } = await post({ sessionId: NEW_SESSION, message: 'halo' });
    assert.equal(status, 404);
    assert.equal(body.error.code, 'SESSION_NOT_FOUND');
    assert.equal(mlCalls.length, 0);
  });

  it('validasi: pesan kosong, terlalu panjang, sessionId bukan UUID, field asing', async () => {
    for (const bad of [{ message: '   ' }, { message: 'x'.repeat(501) }, { message: 'a', sessionId: '123' }, { message: 'a', history: [] }]) {
      const { status, body } = await post(bad);
      assert.equal(status, 400, JSON.stringify(bad));
      assert.equal(body.error.code, 'BAD_REQUEST');
    }
    assert.equal(mlCalls.length, 0);
  });

  it('ml-service mati: 503 AI_UNAVAILABLE dan tidak ada yang disimpan', async () => {
    mlReply = new ApiError(503, 'AI_UNAVAILABLE', 'Dee Bot sedang tidak tersedia.');
    const { status, body } = await post({ message: 'halo' });
    assert.equal(status, 503);
    assert.equal(body.error.code, 'AI_UNAVAILABLE');
    assert.equal(store.saved.length, 0);
  });

  it('database gagal menyimpan: 503, tidak mengaku tersimpan', async () => {
    store.saveExchange = async () => {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Riwayat chat belum dapat diakses.');
    };
    const { status, body } = await post({ message: 'halo' });
    assert.equal(status, 503);
    assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
    assert.equal(store.sessions.has(NEW_SESSION), false);
  });

  it('rekomendasi: item dirapikan ke bentuk OrderLine', async () => {
    mlReply = {
      ...ML_ORDER,
      intent: 'rekomendasi',
      recommendation: {
        guests: 50, budget: null, currency: 'IDR', estimatedTotal: 1250000,
        items: [{ slug: 'nasi-liwet-solo', name: 'Paket Nasi Liwet Solo', quantity: 50, unit: 'porsi', unitPrice: 25000, subtotal: 1250000 }],
      },
      cartSuggestions: [{ slug: 'nasi-liwet-solo', qty: 50 }],
    };
    const { body } = await post({ message: 'arisan 50 orang' });
    assert.deepEqual(body.data.recommendation.items[0], {
      slug: 'nasi-liwet-solo', name: 'Paket Nasi Liwet Solo', quantity: 50, unitPrice: 25000, subtotal: 1250000,
    });
    assert.equal(body.data.recommendation.budget, null);
  });

  it('fallback LLM tetap 200 dengan degraded true', async () => {
    mlReply = { ...ML_ORDER, intent: 'tanya_menu', route: 'fallback', action: null, cartSuggestions: null, degraded: true };
    const { status, body } = await post({ message: 'menu apa saja?' });
    assert.equal(status, 200);
    assert.equal(body.data.degraded, true);
    assert.equal(body.data.route, 'fallback');
  });
});

describe('GET /chat/:sessionId/messages', () => {
  it('mengembalikan riwayat urut naik, field AI hanya di pesan assistant', async () => {
    const { status, body } = await get(`/chat/${SESSION}/messages`);
    assert.equal(status, 200);
    assert.equal(body.data.count, 2);
    assert.deepEqual(Object.keys(body.data.messages[0]).sort(), ['content', 'createdAt', 'messageId', 'role']);
    assert.equal(body.data.messages[1].confidence, 0.99);
    assert.equal(body.data.messages[1].intent, 'sapaan');
  });

  it('limit dibatasi 1–50 dan query asing ditolak', async () => {
    for (const q of ['?limit=0', '?limit=51', '?limit=abc', '?foo=1']) {
      const { status } = await get(`/chat/${SESSION}/messages${q}`);
      assert.equal(status, 400, q);
    }
  });

  it('sessionId bukan UUID: 400; tidak dikenal: 404', async () => {
    assert.equal((await get('/chat/abc/messages')).status, 400);
    assert.equal((await get(`/chat/${NEW_SESSION}/messages`)).status, 404);
  });
});

describe('mapper dan rate limit', () => {
  it('add_to_cart maksimal 6 item, slug unik, jumlah valid', () => {
    const slugs = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    const ml = {
      action: 'add_to_cart',
      cartSuggestions: [
        { slug: 'a', qty: 20 }, { slug: 'a', qty: 25 }, { slug: 'b', qty: 0 },
        ...['c', 'd', 'e', 'f', 'g'].map((slug) => ({ slug, qty: 20 })),
        { slug: 'h', qty: 20 },
      ],
    };
    assert.deepEqual(toPublicAction(ml, slugs).items.map((item) => item.slug), ['a', 'c', 'd', 'e', 'f', 'g']);
    assert.equal(toPublicAction({ action: 'open_order_form' }, slugs), null);
    assert.deepEqual(toPublicAction({ action: 'contact_owner' }, slugs), { type: 'contact_owner' });
  });

  it('rate limit: request ke-21 dalam semenit ditolak 429 dengan Retry-After', () => {
    let clock = 0;
    const limiter = rateLimit({ limit: 20, now: () => clock });
    const headers = {};
    const res = { set: (key, value) => { headers[key] = value; } };
    const results = [];
    for (let i = 0; i < 21; i += 1) limiter({ ip: '1.1.1.1' }, res, (error) => results.push(error));
    assert.equal(results.slice(0, 20).every((error) => error === undefined), true);
    assert.equal(results[20].status, 429);
    assert.equal(headers['Retry-After'], '60');
    clock = 60_000;
    limiter({ ip: '1.1.1.1' }, res, (error) => results.push(error));
    assert.equal(results[21], undefined);
  });
});
