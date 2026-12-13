import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import express from 'express';
import { signAdminToken } from '../src/auth/adminToken.js';
import { adminImagePath, removeMenuImage } from '../src/lib/menuImage.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createMenusRouter } from '../src/routes/menus.js';

const SUPABASE = 'https://proyek.supabase.co';
const ADMIN_PHOTO = `${SUPABASE}/storage/v1/object/public/menu-images/menus/abc-123.jpeg`;
const SEED_PHOTO = `${SUPABASE}/storage/v1/object/public/menu-images/nasi-box-katsu.jpg`;

const ROW = {
  slug: 'menu-baru', name: 'Menu Baru', category: 'box', description: 'Nasi dan lauk.', price: 25000,
  unit: 'porsi', min_qty: 20, image_url: null, is_available: true, is_popular: false, sort_order: 0,
  updated_at: '2026-12-13T00:00:00+00:00',
};

function storageClient({ inUse = 0, removeError = null } = {}) {
  const removed = [];
  const client = {
    removed,
    from: () => ({
      select: () => ({ eq: async () => ({ count: inUse, error: null }) }),
    }),
    storage: { from: () => ({ remove: async (paths) => { removed.push(...paths); return { error: removeError }; } }) },
  };
  return client;
}

describe('adminImagePath', () => {
  beforeEach(() => { process.env.SUPABASE_URL = SUPABASE; });

  it('hanya foto unggahan admin di folder menus/ yang boleh dihapus', () => {
    assert.equal(adminImagePath(ADMIN_PHOTO), 'menus/abc-123.jpeg');
    assert.equal(adminImagePath(SEED_PHOTO), null);
    assert.equal(adminImagePath('https://example.com/storage/v1/object/public/menu-images/menus/x.jpg'), null);
    assert.equal(adminImagePath(`${SUPABASE}/storage/v1/object/public/menu-images/menus/../nasi.jpg`), null);
    assert.equal(adminImagePath(`${SUPABASE}/storage/v1/object/public/bucket-lain/menus/x.jpg`), null);
    assert.equal(adminImagePath(null), null);
    assert.equal(adminImagePath('bukan url'), null);
  });
});

describe('removeMenuImage', () => {
  beforeEach(() => { process.env.SUPABASE_URL = SUPABASE; });

  it('menghapus foto admin yang tidak dipakai menu lain', async () => {
    const client = storageClient();
    assert.equal(await removeMenuImage(client, ADMIN_PHOTO), true);
    assert.deepEqual(client.removed, ['menus/abc-123.jpeg']);
  });

  it('tidak menghapus foto yang masih dipakai menu lain atau foto asli tim', async () => {
    const dipakai = storageClient({ inUse: 1 });
    assert.equal(await removeMenuImage(dipakai, ADMIN_PHOTO), false);
    const seed = storageClient();
    assert.equal(await removeMenuImage(seed, SEED_PHOTO), false);
    assert.deepEqual([...dipakai.removed, ...seed.removed], []);
  });

  it('gagal hapus di Storage tidak melempar error', async () => {
    const client = storageClient({ removeError: { message: 'gagal' } });
    assert.equal(await removeMenuImage(client, ADMIN_PHOTO), false);
  });
});

describe('route menu membersihkan foto lama', () => {
  let server;
  let baseUrl;
  let token;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'rahasia-jwt-uji-foto';
    token = await signAdminToken({ username: 'deekitchen' });
  });

  afterEach(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    server = null;
  });

  async function start(router) {
    const app = express();
    app.use(express.json());
    app.use('/menus', router);
    app.use(errorHandler);
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/menus`;
  }

  function call(method, path, body) {
    return fetch(`${baseUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  it('DELETE menu ikut membersihkan fotonya', async () => {
    const cleaned = [];
    const client = {
      from: () => ({ delete: () => ({ eq: () => ({ select: async () => ({ data: [{ slug: 'menu-baru', image_url: ADMIN_PHOTO }], error: null }) }) }) }),
    };
    await start(createMenusRouter({ getAdminClient: () => client, cleanupImage: async (_c, url) => cleaned.push(url) }));
    const res = await call('DELETE', '/menu-baru');
    assert.equal(res.status, 204);
    assert.deepEqual(cleaned, [ADMIN_PHOTO]);
  });

  it('DELETE tetap 204 walau pembersihan foto gagal', async () => {
    const client = {
      from: () => ({ delete: () => ({ eq: () => ({ select: async () => ({ data: [{ slug: 'menu-baru', image_url: ADMIN_PHOTO }], error: null }) }) }) }),
    };
    await start(createMenusRouter({ getAdminClient: () => client, cleanupImage: async () => { throw new Error('storage mati'); } }));
    assert.equal((await call('DELETE', '/menu-baru')).status, 204);
  });

  function patchClient(previous, updated) {
    return {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { image_url: previous }, error: null }) }) }),
        update: () => ({ eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { ...ROW, image_url: updated }, error: null }) }) }) }),
      }),
    };
  }

  it('ganti foto lewat PATCH membersihkan foto lama', async () => {
    const cleaned = [];
    const baru = `${SUPABASE}/storage/v1/object/public/menu-images/menus/baru.png`;
    await start(createMenusRouter({ getAdminClient: () => patchClient(ADMIN_PHOTO, baru), cleanupImage: async (_c, url) => cleaned.push(url) }));
    const res = await call('PATCH', '/menu-baru', { imageUrl: baru });
    assert.equal(res.status, 200);
    assert.deepEqual(cleaned, [ADMIN_PHOTO]);
  });

  it('PATCH tanpa mengganti foto tidak membersihkan apa pun', async () => {
    const cleaned = [];
    await start(createMenusRouter({ getAdminClient: () => patchClient(ADMIN_PHOTO, ADMIN_PHOTO), cleanupImage: async (_c, url) => cleaned.push(url) }));
    assert.equal((await call('PATCH', '/menu-baru', { imageUrl: ADMIN_PHOTO })).status, 200);
    assert.equal((await call('PATCH', '/menu-baru', { price: 30000 })).status, 200);
    assert.deepEqual(cleaned, []);
  });
});
