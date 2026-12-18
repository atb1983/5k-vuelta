// Minimal QR Code encoder for 5K La Vuelta Verde runner codes (version 3-M, byte mode).
// Supports up to 42 UTF-8 bytes, which covers "5KVERDE:" + max 20-char runnerId.
const QR_VERSION = 3;
const QR_SIZE = 29;
const DATA_CODEWORDS = 44;
const EC_CODEWORDS = 26;
const MAX_BYTES = 42;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, degree) {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= gfMul(gen[i + 1], factor);
  }
  return rem;
}

function buildCodewords(bytes) {
  const bits = [];
  const append = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  append(0b0100, 4); // byte mode
  append(bytes.length, 8); // version 1-9 character count
  for (const b of bytes) append(b, 8);
  const capacityBits = DATA_CODEWORDS * 8;
  append(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  let pad = 0xec;
  while (data.length < DATA_CODEWORDS) {
    data.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }
  return [...data, ...rsRemainder(data, EC_CODEWORDS)];
}

export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  if (!bytes.length) throw new Error('QR_TEXT_EMPTY');
  if (bytes.length > MAX_BYTES) throw new Error('QR_TEXT_TOO_LONG');
  const codewords = buildCodewords(bytes);
  const modules = Array.from({ length: QR_SIZE }, () => new Array(QR_SIZE).fill(false));
  const isFunction = Array.from({ length: QR_SIZE }, () => new Array(QR_SIZE).fill(false));

  const setFunction = (x, y, value) => {
    if (x < 0 || y < 0 || x >= QR_SIZE || y >= QR_SIZE) return;
    modules[y][x] = !!value;
    isFunction[y][x] = true;
  };

  // Timing patterns
  for (let i = 0; i < QR_SIZE; i++) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }
  // Finder patterns and separators
  for (const [cx, cy] of [[3, 3], [QR_SIZE - 4, 3], [3, QR_SIZE - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunction(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  }
  // Single alignment pattern for version 3 at (22, 22)
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      setFunction(22 + dx, 22 + dy, dist !== 1);
    }
  }

  // Format information: EC level M (00), mask 0
  const formatData = 0;
  let rem = formatData;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const formatBits = ((formatData << 10) | rem) ^ 0x5412;
  const getBit = (value, i) => ((value >>> i) & 1) !== 0;
  for (let i = 0; i <= 5; i++) setFunction(8, i, getBit(formatBits, i));
  setFunction(8, 7, getBit(formatBits, 6));
  setFunction(8, 8, getBit(formatBits, 7));
  setFunction(7, 8, getBit(formatBits, 8));
  for (let i = 9; i < 15; i++) setFunction(14 - i, 8, getBit(formatBits, i));
  for (let i = 0; i < 8; i++) setFunction(QR_SIZE - 1 - i, 8, getBit(formatBits, i));
  for (let i = 8; i < 15; i++) setFunction(8, QR_SIZE - 15 + i, getBit(formatBits, i));
  setFunction(8, QR_SIZE - 8, true); // fixed dark module

  // Data modules, zig-zag placement, mask 0: (x + y) % 2 === 0
  let bitIndex = 0;
  for (let right = QR_SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < QR_SIZE; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? QR_SIZE - 1 - vert : vert;
        if (isFunction[y][x]) continue;
        let dark = false;
        if (bitIndex < codewords.length * 8) {
          dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) !== 0;
          bitIndex++;
        }
        if ((x + y) % 2 === 0) dark = !dark;
        modules[y][x] = dark;
      }
    }
  }

  return modules;
}

export function qrSvg(text, { margin = 4 } = {}) {
  const matrix = encodeQrMatrix(text);
  const total = matrix.length + margin * 2;
  let path = '';
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix.length; x++) {
      if (matrix[y][x]) path += `M${x + margin},${y + margin}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="256" height="256" shape-rendering="crispEdges" role="img" aria-label="Código QR"><rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

export function qrSvgDataUrl(text, opts) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg(text, opts))}`;
}

export function qrPngDataUrl(text, { scale = 8, margin = 4 } = {}) {
  if (typeof document === 'undefined') return '';
  const matrix = encodeQrMatrix(text);
  const total = matrix.length + margin * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = total * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix.length; x++) {
      if (matrix[y][x]) {
        ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
      }
    }
  }
  return canvas.toDataURL('image/png');
}

export const QR_INFO = { version: QR_VERSION, size: QR_SIZE, maxBytes: MAX_BYTES };
