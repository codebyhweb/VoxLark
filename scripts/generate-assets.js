/**
 * Generates the app icon + splash assets with zero external image tooling.
 * Produces valid PNGs (truecolour + alpha) so Expo's asset pipeline and the
 * Android launcher can consume them.
 *
 * Run: node scripts/generate-assets.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'assets');

const BG = [0x0b, 0x12, 0x20];
const CARD = [0x17, 0x24, 0x3a];
const GREEN = [0x22, 0xc5, 0x5e];
const GREEN_DEEP = [0x16, 0xa3, 0x4a];

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
}

function encodePng(width, height, pixels) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeCanvas(size, fill) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    pixels[i * 4] = fill[0];
    pixels[i * 4 + 1] = fill[1];
    pixels[i * 4 + 2] = fill[2];
    pixels[i * 4 + 3] = 255;
  }
  return pixels;
}

/** Signed distance to a rounded rectangle, used for anti-aliased edges. */
function sdRoundRect(px, py, cx, cy, halfW, halfH, r) {
  const qx = Math.abs(px - cx) - (halfW - r);
  const qy = Math.abs(py - cy) - (halfH - r);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - r;
}

function blend(pixels, size, x, y, color, alpha) {
  if (x < 0 || y < 0 || x >= size || y >= size || alpha <= 0) return;
  const i = (y * size + x) * 4;
  const a = Math.min(1, alpha);
  pixels[i] = Math.round(pixels[i] * (1 - a) + color[0] * a);
  pixels[i + 1] = Math.round(pixels[i + 1] * (1 - a) + color[1] * a);
  pixels[i + 2] = Math.round(pixels[i + 2] * (1 - a) + color[2] * a);
  pixels[i + 3] = 255;
}

/**
 * Draws the LinguaMind mark: a rounded card with a speech-bubble glyph made of
 * four vertical waveform bars in brand green.
 */
function drawMark(pixels, size, scale = 0.62, transparentBg = false) {
  const cx = size / 2;
  const half = (size * scale) / 2;
  const radius = size * 0.22;

  if (!transparentBg) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = sdRoundRect(x + 0.5, y + 0.5, cx, cx, half, half, radius);
        blend(pixels, size, x, y, CARD, Math.min(1, Math.max(0, 0.5 - d)));
      }
    }
  }

  const bars = [0.38, 0.62, 0.46, 0.28];
  const barW = (size * scale) / 9;
  const gap = barW * 1.1;
  const totalW = bars.length * barW + (bars.length - 1) * gap;

  for (let b = 0; b < bars.length; b++) {
    const barH = size * scale * (bars[b] ?? 0.4);
    const x0 = cx - totalW / 2 + b * (barW + gap);
    const y0 = cx - barH / 2;
    for (let y = Math.floor(y0); y < Math.ceil(y0 + barH); y++) {
      for (let x = Math.floor(x0); x < Math.ceil(x0 + barW); x++) {
        const d = sdRoundRect(x + 0.5, y + 0.5, x0 + barW / 2, y0 + barH / 2, barW / 2, barH / 2, barW / 2);
        const base = b === 1 ? GREEN_DEEP : GREEN;
        blend(pixels, size, x, y, base, Math.min(1, Math.max(0, 0.5 - d)));
      }
    }
  }
}

function write(name, size, { transparentBg = false, inset = 0.62 } = {}) {
  const pixels = transparentBg ? Buffer.alloc(size * size * 4) : makeCanvas(size, BG);
  drawMark(pixels, size, inset, transparentBg);
  const file = path.join(OUT, name);
  fs.writeFileSync(file, encodePng(size, size, pixels));
  return { name, size, bytes: fs.statSync(file).size };
}

fs.mkdirSync(OUT, { recursive: true });
const results = [
  write('icon.png', 1024, { inset: 0.62 }),
  write('adaptive-icon.png', 1024, { transparentBg: true, inset: 0.5 }),
  write('splash-icon.png', 512, { transparentBg: true, inset: 0.7 }),
  write('favicon.png', 96, { inset: 0.66 }),
];
for (const r of results) {
  console.log(`${r.name} ${r.size}x${r.size} ${r.bytes} bytes`);
}
