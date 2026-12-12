// G13: no tracked file (and no commit message or author) holds the owner's Windows username or a local user path.
// The username comes from the environment at run time, never from a file (R16).
//   node tools/infra/scan-paths.mjs              scan every tracked file and the staged blobs
//   node tools/infra/scan-paths.mjs --staged     scan the staged diff only (before a commit)
//   node tools/infra/scan-paths.mjs --history    scan the commits that are not upstream's (before a push)
//   node tools/infra/scan-paths.mjs --control
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { git, repoRoot, reportControl, tmpDir, rmDir, UPSTREAM_BASE } from './lib.mjs';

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

function trackedFiles() { return git(['ls-files', '-z']).split('\0').filter(Boolean); }

export function scanFiles(root, rels, ns) {
  const found = [];
  for (const r of rels) {
    const f = path.join(root, r);
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) continue;
    const hits = scanBuffer(fs.readFileSync(f), r, ns);
    if (hits.length) found.push(`${r}: ${hits.join(', ')}`);
  }
  return found;
}

const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  const ns = needles();
  const user = ns[0];
  const t = tmpDir('scan-control');
  try {
    const forms = {
      'the username as a word': `author ${user}\n`,
      'a Windows path with backslashes': `C:\\Users\\${user}\\project\n`,
      'a Windows path with slashes': `C:/Users/${user}/project\n`,
      'a Git Bash path': `/c/Users/${user}/project\n`,
      'the app data folder': `C:\\Users\\${user}\\AppData\\Roaming\\Claude\n`,
      'the temp folder': `${user}/AppData/Local/Temp/claude\n`,
    };
    const cases = [];
    fs.writeFileSync(path.join(t, 'clean.txt'), 'nothing to see here\n');
    cases.push(['a clean file passes', scanFiles(t, ['clean.txt'], ns).length === 0]);
    for (const [name, content] of Object.entries(forms)) {
      fs.writeFileSync(path.join(t, 'planted.txt'), content);
      cases.push([`planted: ${name}`, scanFiles(t, ['planted.txt'], ns).length === 1]);
    }
    const rc = reportControl('scan-paths', cases);
    process.exit(rc);
  } finally { rmDir(t); }
}

// Scans [name, blobSha] pairs: every distinct blob is read once through one git cat-file --batch.
export function scanBlobs(pairs, ns) {
  const shas = [...new Set(pairs.map((p) => p[1]))];
  const out = execFileSync('git', ['cat-file', '--batch'], { cwd: repoRoot, input: shas.join('\n') + '\n', maxBuffer: 1 << 30 });
  const hitsBySha = new Map();
  let pos = 0;
  for (const sha of shas) {
    const nl = out.indexOf(10, pos);
    const [, , size] = out.toString('latin1', pos, nl).split(' ');
    const body = out.subarray(nl + 1, nl + 1 + Number(size));
    hitsBySha.set(sha, scanBuffer(body, '', ns));
    pos = nl + 1 + Number(size) + 1;
  }
  const found = [];
  for (const [name, sha] of pairs) {
    const hits = [...new Set([...hitsBySha.get(sha), ...scanBuffer(Buffer.alloc(0), name, ns)])];
    if (hits.length) found.push(`${name}: ${hits.join(', ')}`);
  }
  return found;
}
const indexPairs = () => git(['ls-files', '-s', '-z']).split('\0').filter(Boolean).map((r) => { const m = /^\d+ ([0-9a-f]{40}) \d\t(.*)$/.exec(r); return [m[2], m[1]]; });

const ns = needles();
let problems = [];
if (argv.includes('--history')) {
  const out = git(['log', '--format=%H%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x01', `${UPSTREAM_BASE}..HEAD`]);
  for (const rec of out.split('\x01').filter((x) => x.trim())) {
    const [h, ...rest] = rec.trim().split('\0');
    if (scanBuffer(Buffer.from(rest.join(' ')), '', ns).length) problems.push(`${h}: commit message or author`);
  }
  const pairs = [];
  const raw = git(['log', '--format=', '--raw', '--no-abbrev', '-z', '--no-renames', `${UPSTREAM_BASE}..HEAD`]).split('\0').filter(Boolean);
  for (let k = 0; k < raw.length; k++) {
    const m = /^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) (\w)$/.exec(raw[k]);
    if (m) { const name = raw[++k]; if (m[2] !== 'D') pairs.push([name, m[1]]); }
  }
  problems.push(...scanBlobs(pairs, ns));
} else if (argv.includes('--staged')) {
  const head = new Map(git(['ls-tree', '-r', '-z', 'HEAD']).split('\0').filter(Boolean).map((r) => { const m = /^\d+ blob ([0-9a-f]{40})\t(.*)$/.exec(r); return [m[2], m[1]]; }));
  problems.push(...scanBlobs(indexPairs().filter(([n, s]) => head.get(n) !== s), ns));
} else {
  problems = scanFiles(repoRoot, trackedFiles(), ns);
  const head = new Map(git(['ls-files', '-z']).split('\0').filter(Boolean).map((n) => [n, 1]));
  problems.push(...scanBlobs(indexPairs(), ns).map((x) => x + ' (index)'));
  problems = [...new Set(problems)];
}
if (problems.length) { console.log(`PATH SCAN FAILED ${problems.length} hit(s)`); problems.slice(0, 30).forEach((p) => console.log(p)); process.exit(1); }
console.log(`PATH SCAN OK no username or local path in ${argv.includes('--history') ? 'the port commits' : argv.includes('--staged') ? 'the staged files' : 'the tracked files'}`);
