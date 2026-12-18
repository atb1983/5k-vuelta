import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix, qrSvg, qrSvgDataUrl, QR_INFO } from './qr.js';

const FINDER = [
  '1111111',
  '1000001',
  '1011101',
  '1011101',
  '1011101',
  '1000001',
  '1111111',
];

test('encodeQrMatrix builds version 3 matrix with finder patterns', () => {
  const m = encodeQrMatrix('5KVERDE:A1002966');
  assert.equal(m.length, QR_INFO.size);
  assert.equal(QR_INFO.version, 3);
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 7; x++) {
      assert.equal(m[y][x] ? '1' : '0', FINDER[y][x], `top-left ${x},${y}`);
    }
  }
  // Dark module at (x=8, y=size-8)
  assert.equal(m[QR_INFO.size - 8][8], true);
  // Timing pattern row/col 6 outside finders alternates
  for (let i = 8; i <= 20; i++) {
    assert.equal(m[6][i], i % 2 === 0, `timing col ${i}`);
    assert.equal(m[i][6], i % 2 === 0, `timing row ${i}`);
  }
});

test('QR output is deterministic and different for different IDs', () => {
  const a = encodeQrMatrix('5KVERDE:A1');
  const b = encodeQrMatrix('5KVERDE:A1');
  const c = encodeQrMatrix('5KVERDE:B2');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('qrSvg and data URL contain only generated markup', () => {
  const svg = qrSvg('5KVERDE:A1');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<path d="M/);
  assert.ok(qrSvgDataUrl('5KVERDE:A1').startsWith('data:image/svg+xml;charset=utf-8,'));
});

test('encodeQrMatrix rejects empty and overlong input', () => {
  assert.throws(() => encodeQrMatrix(''), /QR_TEXT_EMPTY/);
  assert.throws(() => encodeQrMatrix('x'.repeat(43)), /QR_TEXT_TOO_LONG/);
  assert.equal(encodeQrMatrix('5KVERDE:' + 'A'.repeat(20)).length, 29);
});
