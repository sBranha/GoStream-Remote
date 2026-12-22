'use strict';
/*
 * Graphics packages as ZIP files: written as a stream (videos are never held in memory) and read back from a file.
 * Writing stores files as they are (pictures and videos don't shrink anyway); reading also understands
 * compressed entries, so a package re-zipped by Windows or a Mac still opens.
 */
const fs = require('fs');
const zlib = require('zlib');

const TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  TABLE[n] = c;
}
function crc32(buf, crc = 0) {
  let c = ~crc;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

/**
 * Write a ZIP to a stream. entries: [{ name, data: Buffer } | { name, path }]. Resolves when done.
 * Each file: a header, the bytes, then a "data descriptor" with its size and CRC (worked out on the way).
 */
async function writeZip(out, entries) {
  let offset = 0;
  const central = [];
  const write = (b) =>
    new Promise((resolve, reject) => {
      offset += b.length;
      if (out.write(b)) resolve();
      else {
        out.once('drain', resolve);
        out.once('error', reject);
      }
    });
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const start = offset;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x0808, 6); // sizes come after the data; names are UTF-8
    h.writeUInt16LE(0, 8); // stored
    h.writeUInt32LE(0, 10);
    h.writeUInt16LE(name.length, 26);
    await write(Buffer.concat([h, name]));
    let crc = 0;
    let size = 0;
    if (e.data) {
      crc = crc32(e.data);
      size = e.data.length;
      await write(e.data);
    } else {
      const rs = fs.createReadStream(e.path, { highWaterMark: 1 << 20 });
      for await (const chunk of rs) {
        crc = crc32(chunk, crc);
        size += chunk.length;
        await write(chunk);
      }
    }
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0);
    dd.writeUInt32LE(crc, 4);
    dd.writeUInt32LE(size, 8);
    dd.writeUInt32LE(size, 12);
    await write(dd);
    central.push({ name, crc, size, start });
  }
  const cdStart = offset;
  for (const c of central) {
    const h = Buffer.alloc(46);
    h.writeUInt32LE(0x02014b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(20, 6);
    h.writeUInt16LE(0x0808, 8);
    h.writeUInt16LE(0, 10);
    h.writeUInt32LE(0, 12);
    h.writeUInt32LE(c.crc, 16);
    h.writeUInt32LE(c.size, 20);
    h.writeUInt32LE(c.size, 24);
    h.writeUInt16LE(c.name.length, 28);
    h.writeUInt32LE(c.start, 42);
    await write(Buffer.concat([h, c.name]));
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(offset - cdStart, 12);
  end.writeUInt32LE(cdStart, 16);
  await write(end);
}

/** The files in a ZIP on disk: [{ name, method, csize, size, dataAt }] */
function listZip(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const tailLen = Math.min(size, 66000);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let e = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('not a zip');
    const count = tail.readUInt16LE(e + 10);
    const cdSize = tail.readUInt32LE(e + 12);
    const cdAt = tail.readUInt32LE(e + 16);
    if (count > 5000 || cdAt + cdSize > size) throw new Error('bad zip');
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdAt);
    const out = [];
    let p = 0;
    for (let k = 0; k < count; k++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip');
      const method = cd.readUInt16LE(p + 10);
      const csize = cd.readUInt32LE(p + 20);
      const usize = cd.readUInt32LE(p + 24);
      const nl = cd.readUInt16LE(p + 28);
      const xl = cd.readUInt16LE(p + 30);
      const cl = cd.readUInt16LE(p + 32);
      const lho = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nl);
      p += 46 + nl + xl + cl;
      const lh = Buffer.alloc(30);
      fs.readSync(fd, lh, 0, 30, lho);
      if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error('bad zip');
      const dataAt = lho + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
      out.push({ name, method, csize, size: usize, dataAt });
    }
    return out;
  } finally {
    fs.closeSync(fd);
  }
}

/** Copy one entry out of the ZIP to a file (stored or deflated), at most `limit` bytes */
function extract(file, entry, dest, limit = 1024 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    if (entry.size > limit) return reject(new Error('too big'));
    if (entry.method !== 0 && entry.method !== 8) return reject(new Error('unsupported'));
    const src = fs.createReadStream(file, { start: entry.dataAt, end: entry.dataAt + entry.csize - 1 });
    const ws = fs.createWriteStream(dest);
    let n = 0;
    const pipe = entry.method === 8 ? src.pipe(zlib.createInflateRaw()) : src;
    pipe.on('data', (c) => {
      n += c.length;
      if (n > limit) {
        pipe.destroy();
        ws.destroy();
        reject(new Error('too big'));
      }
    });
    pipe.on('error', reject);
    ws.on('error', reject);
    ws.on('finish', resolve);
    pipe.pipe(ws);
  });
}

module.exports = { writeZip, listZip, extract, crc32 };
