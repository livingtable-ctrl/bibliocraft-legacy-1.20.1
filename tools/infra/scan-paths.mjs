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
import zlib from 'node:zlib';
import { git, repoRoot, reportControl, tmpDir, rmDir, UPSTREAM_BASE, exitClean } from './lib.mjs';

import { needles, scanBuffer } from './lib.mjs';
export { needles, scanBuffer };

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

// a one-entry zip whose entry is deflated (so the username is not visible as plain bytes)
function deflatedZip(name, text) {
  const data = zlib.deflateRawSync(Buffer.from(text));
  const n = Buffer.from(name);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(text.length, 22); lh.writeUInt16LE(n.length, 26);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(text.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(0, 42);
  const cdOff = 30 + n.length + data.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(cdOff, 16);
  return Buffer.concat([lh, n, data, ch, n, end]);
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
    cases.push(['a clean file passes; on a GitHub runner (GITHUB_ACTIONS=true) the environment gives no needle, elsewhere it does', scanFiles(t, ['clean.txt'], ns).length === 0 && needles({ GITHUB_ACTIONS: 'true', USERNAME: 'someone' }).length === 0 && needles({ USERNAME: 'someone' }).length > 0]);
    for (const [name, content] of Object.entries(forms)) {
      fs.writeFileSync(path.join(t, 'planted.txt'), content);
      let ok = scanFiles(t, ['planted.txt'], ns).length === 1;
      if (name === 'the username as a word') { // the same text inside a deflated jar entry must be found too, and a clean jar must pass
        fs.writeFileSync(path.join(t, 'planted.jar'), deflatedZip('a/b.txt', content));
        fs.writeFileSync(path.join(t, 'clean.jar'), deflatedZip('a/b.txt', 'nothing to see here\n'));
        ok = ok && scanFiles(t, ['planted.jar'], ns).length === 1 && scanFiles(t, ['clean.jar'], ns).length === 0 && !fs.readFileSync(path.join(t, 'planted.jar')).toString('latin1').toLowerCase().includes(user);
      }
      cases.push([`planted: ${name}${name === 'the username as a word' ? ' (also inside a deflated jar entry)' : ''}`, ok]);
    }
    const rc = reportControl('scan-paths', cases);
    exitClean(t, rc);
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
if (!ns.length) console.log('PATH SCAN NOTE this run has no owner needles (a GitHub runner does not know the owner name, ruling R13-a): the local scan before each commit and push is the guard');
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
  problems.push(...scanBlobs(indexPairs(), ns).map((x) => x + ' (index)'));
  problems = [...new Set(problems)];
}
if (problems.length) { console.log(`PATH SCAN FAILED ${problems.length} hit(s)`); problems.slice(0, 30).forEach((p) => console.log(p)); process.exit(1); }
console.log(`PATH SCAN OK no username or local path in ${argv.includes('--history') ? 'the port commits' : argv.includes('--staged') ? 'the staged files' : 'the tracked files'}`);
