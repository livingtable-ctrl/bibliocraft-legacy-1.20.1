// A small zip reader (central directory + inflateRaw): names(), read(name), and nested jars (a bundler's inner jar).
import fs from 'node:fs';
import zlib from 'node:zlib';

export function openZip(source) {
  const buf = Buffer.isBuffer(source) ? source : fs.readFileSync(source);
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    entries.set(buf.toString('utf8', p + 46, p + 46 + nlen), { method: buf.readUInt16LE(p + 10), csize: buf.readUInt32LE(p + 20), off: buf.readUInt32LE(p + 42) });
    p += 46 + nlen + xlen + clen;
  }
  return {
    names: () => [...entries.keys()].filter((n) => !n.endsWith('/')),
    read(name) {
      const en = entries.get(name);
      if (!en) return null;
      const start = en.off + 30 + buf.readUInt16LE(en.off + 26) + buf.readUInt16LE(en.off + 28);
      const raw = buf.subarray(start, start + en.csize);
      return en.method === 0 ? raw : zlib.inflateRawSync(raw);
    },
  };
}
