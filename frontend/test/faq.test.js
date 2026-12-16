import assert from 'node:assert/strict';
import test from 'node:test';
import { FAQ, isiJawaban } from '../src/data/faq.js';

test('setiap grup dan pertanyaan FAQ terisi, tanpa pertanyaan dobel', () => {
  const semua = FAQ.flatMap((grup) => {
    assert.ok(grup.judul.trim(), 'judul grup kosong');
    assert.ok(grup.items.length > 0, `grup ${grup.judul} kosong`);
    return grup.items;
  });
  for (const item of semua) {
    assert.ok(item.q.trim() && item.a.trim(), `pertanyaan atau jawaban kosong: ${item.q}`);
  }
  const pertanyaan = semua.map((item) => item.q);
  assert.equal(new Set(pertanyaan).size, pertanyaan.length);
});

test('{minimum} diganti dengan minimum dari data menu', () => {
  assert.equal(isiJawaban('Minimal {minimum} porsi.', { minimum: 20 }), 'Minimal 20 porsi.');
  const sisa = FAQ.flatMap((grup) => grup.items).filter((item) => /\{\w+\}/.test(isiJawaban(item.a, { minimum: 20 })));
  assert.deepEqual(sisa, []);
});
