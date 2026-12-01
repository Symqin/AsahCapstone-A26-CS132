import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

// Test ini berjalan tanpa Supabase: environment database sengaja dikosongkan.
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_PUBLISHABLE_KEY;
delete process.env.SUPABASE_SECRET_KEY;

const { default: app } = await import('../src/app.js');

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(() => new Promise((resolve) => server.close(resolve)));

async function request(path, options) {
  const res = await fetch(`${baseUrl}${path}`, options);
  return { status: res.status, body: await res.json() };
}

function postJson(path, rawBody) {
  return request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: rawBody,
  });
}

describe('GET /health', () => {
  it('tetap 200 walau database belum dikonfigurasi', async () => {
    const { status, body } = await request('/health');
    assert.equal(status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.db, 'down');
    assert.equal(body.ml, 'down');
    assert.match(body.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+07:00$/);
  });
});

describe('GET /menus', () => {
  it('menolak kategori yang tidak dikenal', async () => {
    const { status, body } = await request('/menus?category=pizza');
    assert.equal(status, 400);
    assert.equal(body.error.code, 'INVALID_CATEGORY');
  });

  it('menolak query parameter yang tidak dikenal', async () => {
    const { status, body } = await request('/menus?foo=1');
    assert.equal(status, 400);
    assert.equal(body.error.code, 'BAD_REQUEST');
  });

  it('menolak available selain true/false', async () => {
    const { status, body } = await request('/menus?available=ya');
    assert.equal(status, 400);
    assert.equal(body.error.code, 'BAD_REQUEST');
  });

  it('menolak category yang dikirim lebih dari sekali', async () => {
    const { status } = await request('/menus?category=box&category=bowl');
    assert.equal(status, 400);
  });

  it('menjawab 503 jika Supabase belum dikonfigurasi', async () => {
    const { status, body } = await request('/menus');
    assert.equal(status, 503);
    assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
  });
});

describe('error umum', () => {
  it('route tidak dikenal menjawab 404 NOT_FOUND', async () => {
    const { status, body } = await request('/tidak-ada');
    assert.equal(status, 404);
    assert.equal(body.error.code, 'NOT_FOUND');
  });

  it('JSON rusak menjawab 400 BAD_REQUEST', async () => {
    const { status, body } = await postJson('/chat', '{rusak');
    assert.equal(status, 400);
    assert.equal(body.error.code, 'BAD_REQUEST');
  });

  it('body lebih dari 32kb menjawab 400, bukan 500', async () => {
    const big = JSON.stringify({ message: 'x'.repeat(40_000) });
    const { status, body } = await postJson('/chat', big);
    assert.equal(status, 400);
    assert.equal(body.error.code, 'BAD_REQUEST');
  });

  it('chat dan pesanan masih stub 503', async () => {
    const chat = await postJson('/chat', JSON.stringify({ message: 'halo' }));
    const order = await postJson('/orders/whatsapp-link', '{}');
    assert.equal(chat.status, 503);
    assert.equal(order.status, 503);
  });
});
