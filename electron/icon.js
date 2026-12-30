const zlib = require('zlib');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createIconPng(size = 64) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.18;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;

      // Rounded rectangle mask
      const pad = size * 0.06;
      const rx = Math.max(pad + radius - x, 0, x - (size - pad - radius));
      const ry = Math.max(pad + radius - y, 0, y - (size - pad - radius));
      const dist = Math.hypot(rx, ry);

      if (dist > radius) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Gradient background (#0f172a -> #1e293b with subtle cyan/indigo accent)
      const t = (x + y) / (2 * size);
      let r = Math.round(18 + t * 24);
      let g = Math.round(28 + t * 44);
      let b = Math.round(58 + t * 72);
      let a = 255;

      // Subtle border highlight
      if (dist > radius - 1.5) {
        r = 56;
        g = 189;
        b = 248;
        a = 180;
      }

      // Play triangle in center
      const px = (x - cx) / size;
      const py = (y - cy) / size;
      const inTriangle =
        px >= -0.14 &&
        px <= 0.22 &&
        Math.abs(py) <= ((0.22 - px) / 0.36) * 0.24;

      if (inTriangle) {
        r = 56;
        g = 225;
        b = 180;
        a = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

module.exports = { createIconPng };
