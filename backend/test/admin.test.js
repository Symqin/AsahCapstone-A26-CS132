import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import express from 'express';
import { ADMIN_TOKEN_TTL_SECONDS, signAdminToken, verifyAdminToken } from '../src/auth/adminToken.js';
import { requireAdmin } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createAdminRouter } from '../src/routes/admin.js';

const USERNAME = 'deekitchen';
const PASSWORD = 'rahasia-uji';
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);
const JWT_SECRET = 'rahasia-jwt-uji-yang-panjang-sekali';

let server;
let baseUrl;

beforeEach(async () => {
  process.env.ADMIN_USERNAME = USERNAME;
  process.env.ADMIN_PASSWORD_HASH = PASSWORD_HASH;
  process.env.JWT_SECRET = JWT_SECRET;

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', createAdminRouter());
  app.get('/api/v1/protected', requireAdmin, (req, res) => {
    res.json({ data: { username: req.admin.username } });
  });
  app.use(errorHandler);

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function postLogin(body) {
  return fetch(`${baseUrl}/admin/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).then(async (res) => ({ status: res.status, body: await res.json() }));
}

function getProtected(token) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  return fetch(`${baseUrl}/protected`, { headers }).then(async (res) => ({
    status: res.status,
    body: await res.json(),
  }));
}

describe('POST /admin/session', () => {
  it('menerima kredensial benar dan menerbitkan token 12 jam', async () => {
    const { status, body } = await postLogin({ username: USERNAME, password: PASSWORD });

    assert.equal(status, 200);
    assert.equal(body.data.tokenType, 'Bearer');
    assert.equal(body.data.expiresIn, ADMIN_TOKEN_TTL_SECONDS);
    assert.equal(typeof body.data.accessToken, 'string');

    const payload = await verifyAdminToken(body.data.accessToken);
    assert.equal(payload.username, USERNAME);
  });

  it('menolak password salah dengan INVALID_CREDENTIALS', async () => {
    const { status, body } = await postLogin({ username: USERNAME, password: 'salah' });
    assert.equal(status, 401);
    assert.equal(body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(body.error.details.length, 0);
  });

  it('menolak username salah dengan kode yang sama', async () => {
    const { status, body } = await postLogin({ username: 'orang-lain', password: PASSWORD });
    assert.equal(status, 401);
    assert.equal(body.error.code, 'INVALID_CREDENTIALS');
  });

  it('menolak body tanpa password sebagai BAD_REQUEST', async () => {
    const { status, body } = await postLogin({ username: USERNAME });
    assert.equal(status, 400);
    assert.equal(body.error.code, 'BAD_REQUEST');
    assert.ok(body.error.details.some((detail) => detail.field === 'password'));
  });

  it('menolak field yang tidak dikenal', async () => {
    const { status, body } = await postLogin({
      username: USERNAME,
      password: PASSWORD,
      role: 'admin',
    });
    assert.equal(status, 400);
    assert.equal(body.error.code, 'BAD_REQUEST');
    assert.ok(body.error.details.some((detail) => detail.field === 'role'));
  });

  it('membalas 503 jika kredensial admin belum dikonfigurasi', async () => {
    delete process.env.ADMIN_PASSWORD_HASH;
    const { status, body } = await postLogin({ username: USERNAME, password: PASSWORD });
    assert.equal(status, 503);
    assert.equal(body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('membatasi lima percobaan per menit per IP', async () => {
    const statuses = [];
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      const { status } = await postLogin({ username: USERNAME, password: 'salah' });
      statuses.push(status);
    }
    assert.deepEqual(statuses.slice(0, 5), [401, 401, 401, 401, 401]);
    assert.equal(statuses[5], 429);
  });
});

describe('requireAdmin', () => {
  it('menolak request tanpa token', async () => {
    const { status, body } = await getProtected();
    assert.equal(status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });

  it('menolak token yang bukan JWT', async () => {
    const { status, body } = await getProtected('bukan-token');
    assert.equal(status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });

  it('menerima token yang valid dan meneruskan username', async () => {
    const token = await signAdminToken({ username: USERNAME, secret: JWT_SECRET });
    const { status, body } = await getProtected(token);
    assert.equal(status, 200);
    assert.equal(body.data.username, USERNAME);
  });

  it('menolak token kedaluwarsa', async () => {
    const token = await signAdminToken({ username: USERNAME, secret: JWT_SECRET, ttlSeconds: -60 });
    const { status, body } = await getProtected(token);
    assert.equal(status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });

  it('menolak token yang ditandatangani secret lain', async () => {
    const token = await signAdminToken({ username: USERNAME, secret: 'secret-lain' });
    const { status, body } = await getProtected(token);
    assert.equal(status, 401);
    assert.equal(body.error.code, 'UNAUTHORIZED');
  });
});
