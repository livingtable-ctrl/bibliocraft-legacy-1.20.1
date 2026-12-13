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

// Text mode returns a string. { buffer: true } returns a Buffer: Node 24 throws ERR_UNKNOWN_ENCODING for encoding: 'buffer' together with a string input
// (the input is encoded with that name), so buffer mode passes no encoding at all and turns a string input into a Buffer first.
export function gitExecOptions(opts = {}) {
  const o = { cwd: opts.cwd || repoRoot, maxBuffer: 1 << 28, input: opts.input };
  if (opts.buffer) { if (typeof o.input === 'string') o.input = Buffer.from(o.input, 'utf8'); } else o.encoding = 'utf8';
  return o;
}
export function git(args, opts = {}) {
  return execFileSync('git', args, gitExecOptions(opts));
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

// --control for git(): buffer mode with a string input (the Node 24 ERR_UNKNOWN_ENCODING shape), with a Buffer input, with none, and text mode.
// The expected values are git's own blob hashes of the planted input (UTF-8 bytes), so an input encoded any other way gives a different hash.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--control')) {
  const tryRun = (f) => { try { return f(); } catch (e) { return e; } };
  const hash = (opts) => tryRun(() => git(['hash-object', '--stdin'], opts));
  const a = hash({ buffer: true, input: '\u00e9\n' }); // the string-input shape that threw on Node 24
  const b = hash({ buffer: true, input: Buffer.from('x\n') });
  const c = hash({ input: 'x\n' });
  const d = tryRun(() => git(['cat-file', '-p', 'HEAD:port/PLAN.md'], { buffer: true }));
  process.exit(reportControl('lib-git', [
    ['buffer mode with a string input returns a Buffer holding the blob hash of its UTF-8 bytes (no ERR_UNKNOWN_ENCODING on Node 24)', Buffer.isBuffer(a) && a.toString().trim() === 'c6003325155f475bd7c87731607525dce73be9cf'],
    ['buffer mode with a Buffer input returns a Buffer', Buffer.isBuffer(b) && b.toString().trim() === '587be6b4c3f93f93c489c0111bba5596147a26cb'],
    ['text mode returns a string', typeof c === 'string' && c.trim() === '587be6b4c3f93f93c489c0111bba5596147a26cb'],
    ['buffer mode without input returns the file bytes as a Buffer', Buffer.isBuffer(d) && d.length > 0],
    // independent of the Node version (Node 22 accepts the old shape, Node 24 throws): buffer mode never passes an encoding and always turns a string input into a Buffer
    ['the exec options never hold an encoding in buffer mode and hold a Buffer input, and hold encoding utf8 in text mode', (() => { const bo = gitExecOptions({ buffer: true, input: 'x' }); const to = gitExecOptions({ input: 'x' }); return !('encoding' in bo) && Buffer.isBuffer(bo.input) && to.encoding === 'utf8'; })()],
  ], 5));
}
