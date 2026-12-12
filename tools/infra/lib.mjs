// Shared helpers of the infrastructure checks (T1). Every check has a planted-fault --control.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const UPSTREAM_BASE = '52b2346a13ca9406a0ff3c24c07dfd6e4414d159';

export const read = (p) => fs.readFileSync(path.isAbsolute(p) ? p : path.join(repoRoot, p), 'utf8');
export const exists = (p) => fs.existsSync(path.isAbsolute(p) ? p : path.join(repoRoot, p));
export const tmpDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
export const rmDir = (d) => fs.rmSync(d, { recursive: true, force: true });

export function git(args, opts = {}) {
  return execFileSync('git', args, { cwd: opts.cwd || repoRoot, encoding: opts.buffer ? 'buffer' : 'utf8', maxBuffer: 1 << 28, input: opts.input });
}

// A controlled run: each case is [name, boolean]. Prints one line per case and the CONTROL OK / FAILED line.
export function reportControl(label, cases, expected = cases.length) {
  let pass = 0;
  for (const [name, ok] of cases) {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
    if (ok) pass++;
  }
  const good = pass === cases.length && cases.length === expected;
  console.log(good ? `CONTROL OK ${label} ${pass}/${cases.length}` : `CONTROL FAILED ${label} ${pass}/${cases.length}`);
  return good ? 0 : 1;
}

export function parseGradleProps(text) {
  const props = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([^#!\s=:][^=:]*?)\s*[=:]\s*(.*?)\s*$/.exec(line);
    if (m) props[m[1]] = m[2];
  }
  return props;
}

export function runNode(script, args, opts = {}) {
  return spawnSync(process.execPath, [path.join(repoRoot, script), ...args], { encoding: 'utf8', cwd: repoRoot, ...opts });
}

export function sha256File(p) {
  return execFileSync('node', ['-e', `const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync(process.argv[1])).digest('hex'))`, p], { encoding: 'utf8' });
}

// On a GitHub runner the environment names the runner (user `runner`), not the owner, so no needle is taken from it: the owner's name is never
// stored on GitHub, and the local scan before each commit and push is the guard (ruling R13-a).
export function needles(env = process.env) {
  if (env.GITHUB_ACTIONS === 'true') return [];
  const user = (env.USERNAME || env.USER || os.userInfo().username || '').toLowerCase();
  const list = [];
  if (user.length >= 3) list.push(user);
  const home = (env.USERPROFILE || os.homedir() || '').toLowerCase();
  for (const h of [home, home.replace(/\\/g, '/')]) if (h.length > 4) list.push(h);
  if (user) list.push(`c:/users/${user}`, `c:\\users\\${user}`, `/c/users/${user}`, `/users/${user}`, `/home/${user}`);
  return [...new Set(list)];
}

// the inflated contents of every entry of a zip or jar (also zips inside zips), so a compressed entry is scanned too
export function zipParts(buf, depth = 0) {
  const out = [];
  if (depth > 3 || buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) return out;
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return out;
  try {
    const count = buf.readUInt16LE(e + 10);
    let p = buf.readUInt32LE(e + 16);
    for (let i = 0; i < count; i++) {
      const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
      out.push(Buffer.from(buf.toString('utf8', p + 46, p + 46 + nlen))); // the entry name
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const raw = buf.subarray(start, start + csize);
      let data = null;
      try { data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: 1 << 28 }) : null; } catch { data = null; }
      if (data) { out.push(data, ...zipParts(data, depth + 1)); }
      p += 46 + nlen + xlen + clen;
    }
  } catch { /* a damaged zip: the raw bytes are still scanned */ }
  return out;
}

export function scanBuffer(buf, name, ns) {
  const texts = [buf, ...zipParts(buf)].map((b) => b.toString('latin1').toLowerCase());
  const lname = name.toLowerCase();
  const hits = [];
  for (const n of ns) if (texts.some((t) => t.includes(n)) || lname.includes(n)) hits.push(n === ns[0] ? 'the username' : 'a local path form');
  return [...new Set(hits)];
}

// Remove a control's temp folder, then exit: process.exit inside try would skip the finally block.
export function exitClean(dir, code) { rmDir(dir); process.exit(code); }
