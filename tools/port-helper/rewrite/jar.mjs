// Minimal jar reader for the rewrite script: lists the top-level classes of a jar with their `public` flag.
// No dependency: central directory, local headers, zlib inflate, and the class-file constant pool up to access_flags.
import fs from 'node:fs';
import zlib from 'node:zlib';

function entries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory entry');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    out.push({ name, method, csize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function data(buf, e) {
  if (buf.readUInt32LE(e.local) !== 0x04034b50) throw new Error(`bad local header for ${e.name}`);
  const start = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
  const raw = buf.subarray(start, start + e.csize);
  if (e.method === 0) return raw;
  if (e.method === 8) return zlib.inflateRawSync(raw);
  throw new Error(`unsupported compression ${e.method} for ${e.name}`);
}

// access_flags of a class file: skip the constant pool.
export function accessFlags(cls) {
  if (cls.readUInt32BE(0) !== 0xCAFEBABE) throw new Error('not a class file');
  const count = cls.readUInt16BE(8);
  let p = 10;
  for (let i = 1; i < count; i++) {
    const tag = cls[p];
    if (tag === 1) p += 3 + cls.readUInt16BE(p + 1);
    else if (tag === 3 || tag === 4 || tag === 9 || tag === 10 || tag === 11 || tag === 12 || tag === 17 || tag === 18) p += 5;
    else if (tag === 5 || tag === 6) { p += 9; i++; }
    else if (tag === 7 || tag === 8 || tag === 16 || tag === 19 || tag === 20) p += 3;
    else if (tag === 15) p += 4;
    else throw new Error(`unknown constant pool tag ${tag}`);
  }
  return cls.readUInt16BE(p);
}

// -> [{ fqcn: 'a.b.C', pkg: 'a.b', simple: 'C', isPublic: boolean }] for every top-level class (no `$` in the name).
export function jarClasses(file) {
  const buf = fs.readFileSync(file);
  const out = [];
  for (const e of entries(buf)) {
    if (!e.name.endsWith('.class') || e.name.includes('$') || e.name.startsWith('META-INF/')) continue;
    if (/(^|\/)(package-info|module-info)\.class$/.test(e.name)) continue;
    const fqcn = e.name.slice(0, -6).replace(/\//g, '.');
    const i = fqcn.lastIndexOf('.');
    out.push({ fqcn, pkg: fqcn.slice(0, i), simple: fqcn.slice(i + 1), isPublic: (accessFlags(data(buf, e)) & 1) === 1 });
  }
  return out;
}
