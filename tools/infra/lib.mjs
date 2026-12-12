// Shared helpers of the infrastructure checks (T1). Every check has a planted-fault --control.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

export function needles(env = process.env) {
  const user = (env.USERNAME || env.USER || os.userInfo().username || '').toLowerCase();
  const list = [];
  if (user.length >= 3) list.push(user);
  const home = (env.USERPROFILE || os.homedir() || '').toLowerCase();
  for (const h of [home, home.replace(/\\/g, '/')]) if (h.length > 4) list.push(h);
  if (user) list.push(`c:/users/${user}`, `c:\\users\\${user}`, `/c/users/${user}`, `/users/${user}`, `/home/${user}`);
  return [...new Set(list)];
}

export function scanBuffer(buf, name, ns) {
  const text = buf.toString('latin1').toLowerCase();
  const hits = [];
  for (const n of ns) if (text.includes(n) || name.toLowerCase().includes(n)) hits.push(n === ns[0] ? 'the username' : 'a local path form');
  return [...new Set(hits)];
}


// Remove a control's temp folder, then exit: process.exit inside try would skip the finally block.
export function exitClean(dir, code) { rmDir(dir); process.exit(code); }
