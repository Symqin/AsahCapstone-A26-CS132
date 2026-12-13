import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import express from 'express';
import { signAdminToken } from '../src/auth/adminToken.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createAdminRouter } from '../src/routes/admin.js';

const JWT_SECRET = 'rahasia-jwt-uji-upload';

const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('data-png'),
]);

let server;
let baseUrl;
let token;

beforeEach(async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  token = await signAdminToken({ username: 'deekitchen' });
});

afterEach(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
});

function fakeStorage({ fail = false } = {}) {
  const calls = [];
  return {
    calls,
    client: {
      storage: {
        from(bucket) {
          return {
            async upload(path, buffer, options) {
              calls.push({ bucket, path, buffer, options });
              return { error: fail ? { message: 'gagal' } : null };
            },
            getPublicUrl(path) {
              return { data: { publicUrl: `https://storage.test/${bucket}/${path}` } };
            },
          };
        },
      },
    },
  };
}

async function start({ storage = fakeStorage(), makeObjectName = () => 'nama-unik' } = {}) {
  const app = express();
  app.use('/api/v1/admin', createAdminRouter({
    getStorage: () => storage.client,
    makeObjectName,
  }));
  app.use(errorHandler);

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/admin/uploads`;
  return storage;
}

function uploadForm(buffer, type = 'image/png', filename = 'foto.png', field = 'file') {
  const form = new FormData();
  form.append(field, new Blob([buffer], { type }), filename);
  return form;
}

function post(form, auth = true) {
  const headers = auth ? { authorization: `Bearer ${token}` } : {};
  return fetch(baseUrl, { method: 'POST', headers, body: form }).then(async (res) => ({
    status: res.status,
    body: await res.json().catch(() => null),
  }));
}

describe('POST /admin/uploads', () => {
  it('menolak tanpa token', async () => {
    await start();
    const { status, body } = await post(uploadForm(PNG_BYTES), false);
    assert.equal(status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });

  it('mengunggah PNG dan mengembalikan public URL', async () => {
    const storage = await start();
    const { status, body } = await post(uploadForm(PNG_BYTES));

    assert.equal(status, 201);
    assert.equal(body.data.imageUrl, 'https://storage.test/menu-images/menus/nama-unik.png');
    assert.equal(storage.calls[0].bucket, 'menu-images');
    assert.equal(storage.calls[0].options.contentType, 'image/png');
    assert.deepEqual(storage.calls[0].buffer, PNG_BYTES);
  });

  it('menolak file yang isinya bukan gambar walau mimetype gambar', async () => {
    await start();
    const { status, body } = await post(uploadForm(Buffer.from('bukan gambar'), 'image/png'));
    assert.equal(status, 422);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  it('menolak ukuran lebih dari 2 MB', async () => {
    await start();
    const tooBig = Buffer.concat([PNG_BYTES, Buffer.alloc(2 * 1024 * 1024)]);
    const { status, body } = await post(uploadForm(tooBig));
    assert.equal(status, 422);
    assert.match(body.error.details[0].message, /2 MB/);
  });

  it('menolak mimetype yang tidak didukung', async () => {
    await start();
    const { status, body } = await post(uploadForm(PNG_BYTES, 'image/gif', 'foto.gif'));
    assert.equal(status, 422);
    assert.match(body.error.details[0].message, /JPG, PNG, atau WebP/);
  });

  it('menjawab 503 jika penyimpanan gagal', async () => {
    await start({ storage: fakeStorage({ fail: true }) });
    const { status, body } = await post(uploadForm(PNG_BYTES));
    assert.equal(status, 503);
    assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
  });
});
