import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { askMlService, checkMlHealth } from '../src/chat/mlClient.js';

const payload = { message: 'halo', history: [], menuContext: [] };

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('mlClient', () => {
  beforeEach(() => {
    process.env.ML_SERVICE_URL = 'http://ml.local/';
    process.env.INTERNAL_API_KEY = 'rahasia';
  });

  afterEach(() => {
    delete process.env.ML_SERVICE_URL;
    delete process.env.INTERNAL_API_KEY;
  });

  it('mengirim X-Internal-Key dan menu_context ke /v1/chat', async () => {
    let call;
    const body = await askMlService(payload, async (url, options) => {
      call = { url, options };
      return response(200, { reply: 'Halo!', intent: 'sapaan' });
    });
    assert.equal(body.reply, 'Halo!');
    assert.equal(call.url, 'http://ml.local/v1/chat');
    assert.equal(call.options.headers['x-internal-key'], 'rahasia');
    assert.deepEqual(JSON.parse(call.options.body), { message: 'halo', history: [], menu_context: [] });
  });

  it('tanpa konfigurasi, error jaringan, status gagal, atau respons rusak: 503 AI_UNAVAILABLE', async () => {
    const cases = [
      async () => { throw new DOMException('timeout', 'TimeoutError'); },
      async () => response(401, {}),
      async () => response(500, {}),
      async () => response(200, { intent: 'sapaan' }),
      async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } }),
    ];
    for (const fetchImpl of cases) {
      await assert.rejects(askMlService(payload, fetchImpl), { status: 503, code: 'AI_UNAVAILABLE' });
    }
    delete process.env.INTERNAL_API_KEY;
    await assert.rejects(askMlService(payload, async () => response(200, {})), { code: 'AI_UNAVAILABLE' });
  });

  it('health: ok hanya jika model termuat', async () => {
    assert.equal(await checkMlHealth(async () => response(200, { status: 'ok', model_loaded: true })), 'ok');
    assert.equal(await checkMlHealth(async () => response(200, { status: 'unavailable', model_loaded: false })), 'down');
    assert.equal(await checkMlHealth(async () => { throw new Error('x'); }), 'down');
  });
});

describe('masa aktif sesi chat', () => {
  it('sesi dianggap tidak aktif setelah 24 jam tanpa pesan (bisa diatur lewat env)', async () => {
    const { idleCutoff } = await import('../src/chat/history.js');
    const now = Date.parse('2026-12-10T12:00:00.000Z');
    assert.equal(idleCutoff(now), '2026-12-09T12:00:00.000Z');
    assert.equal(idleCutoff(now, 2), '2026-12-10T10:00:00.000Z');
  });
});
