// Shared helpers of the T6 behaviour-diff tools. The 1.21.1 original is read from git (52b2346); the port is read from the working tree
// (forge/src/**) or, for planted-fault runs, from a temp root that mirrors forge/src/**.
//
// A "view" is { list(): string[], read(rel): string|null, buf(rel): Buffer|null } over upstream-form paths (`src/main/java/...`).
//   upstreamView()          the files of git 52b2346 under src/
//   portView(root)          the files of <root>/forge/src/, reported as `src/...`
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(HERE, '..', '..', '..');
export const UPSTREAM_BASE = '52b2346a13ca9406a0ff3c24c07dfd6e4414d159';
export const JAVA_BASE = 'src/main/java/com/github/minecraftschurlimods/bibliocraft/';

export const tmpDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
export const rmDir = (d) => fs.rmSync(d, { recursive: true, force: true });
export const norm = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

export function git(args, opts = {}) {
  return execFileSync('git', args, { cwd: opts.cwd || repoRoot, encoding: opts.buffer ? 'buffer' : 'utf8', maxBuffer: 1 << 29, input: opts.input, stdio: ['pipe', 'pipe', 'pipe'] });
}

let upstreamTree = null;
export function upstreamView() {
  if (!upstreamTree) {
    upstreamTree = new Map();
    for (const rec of git(['ls-tree', '-r', '-z', UPSTREAM_BASE, '--', 'src']).split('\0').filter(Boolean)) {
      const m = /^\d+ blob ([0-9a-f]{40})\t(.*)$/.exec(rec);
      if (m) upstreamTree.set(m[2], m[1]);
    }
  }
  const cache = new Map();
  let loaded = false;
  const buf = (rel) => {
    if (!loaded) { loaded = true; prefetch('src/'); }
    const sha = upstreamTree.get(rel);
    if (!sha) return null;
    if (!cache.has(rel)) cache.set(rel, git(['cat-file', 'blob', sha], { buffer: true }));
    return cache.get(rel);
  };
  // one `git cat-file --batch` run for every file under a prefix (fills the cache)
  const prefetch = (prefix) => {
    const want = [...upstreamTree.keys()].filter((r) => r.startsWith(prefix) && !cache.has(r));
    if (!want.length) return;
    const res = spawnSync('git', ['cat-file', '--batch'], { cwd: repoRoot, input: want.map((r) => `${upstreamTree.get(r)}\n`).join(''), maxBuffer: 1 << 30 });
    const out = res.stdout;
    let pos = 0;
    for (const r of want) {
      const nl = out.indexOf(10, pos);
      const size = Number(out.toString('utf8', pos, nl).split(' ')[2]);
      cache.set(r, out.subarray(nl + 1, nl + 1 + size));
      pos = nl + 1 + size + 1;
    }
  };
  return { name: 'upstream', prefetch, list: () => [...upstreamTree.keys()], buf, read: (rel) => { const b = buf(rel); return b ? norm(b.toString('utf8')) : null; } };
}

function walk(dir, base, out) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
}

export function portView(root = repoRoot) {
  const base = path.join(root, 'forge');
  let files = null;
  const list = () => {
    if (!files) { files = []; walk(path.join(base, 'src'), base, files); }
    return files;
  };
  const buf = (rel) => { const p = path.join(base, rel); return fs.existsSync(p) ? fs.readFileSync(p) : null; };
  return { name: 'port', root, list, buf, read: (rel) => { const b = buf(rel); return b ? norm(b.toString('utf8')) : null; } };
}

export const isJava = (rel) => rel.endsWith('.java');
export const javaList = (view) => view.list().filter(isJava).sort();

// ---- argument parsing -----------------------------------------------------------------------------------------------
export function parseArgs(argv, valued = []) {
  const out = { _: [], flags: new Set(), vals: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const k = a.slice(2);
    if (valued.includes(k)) out.vals[k] = argv[++i];
    else out.flags.add(k);
  }
  return out;
}

// ---- OWNS line of a ledger ------------------------------------------------------------------------------------------
export function ownsGlobs(ledgerPath, root = repoRoot) {
  const p = path.isAbsolute(ledgerPath) ? ledgerPath : path.join(root, ledgerPath);
  const text = norm(fs.readFileSync(p, 'utf8'));
  const m = /^OWNS:\s*(.+)$/m.exec(text);
  if (!m) throw new Error(`no OWNS: line in ${ledgerPath}`);
  return m[1].split(',').map((s) => s.trim().replace(/^`|`$/g, '')).filter(Boolean);
}

function globToRe(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

// forge-relative owned paths (`forge/src/...`) selected from a list of upstream-form paths (`src/...`)
export function ownedRels(globs, rels) {
  const res = globs.map(globToRe);
  return rels.filter((rel) => { const full = `forge/${rel}`; return res.some((re) => re.test(full)); });
}

// ---- Java text helpers ----------------------------------------------------------------------------------------------
// Blank out comments and string/char literal CONTENT while keeping offsets and line breaks, so structure scans are not fooled.
export function maskJava(src) {
  const out = src.split('');
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') out[i++] = ' '; }
    else if (c === '/' && d === '*') { out[i] = out[i + 1] = ' '; i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] !== '\n') out[i] = ' '; i++; } if (i < n) { out[i] = out[i + 1] = ' '; i += 2; } }
    else if (c === '"' && src.startsWith('"""', i)) { i += 3; while (i < n && !src.startsWith('"""', i)) { if (src[i] !== '\n') out[i] = ' '; i++; } i += 3; }
    else if (c === '"') { i++; while (i < n && src[i] !== '"') { if (src[i] === '\\') { out[i] = ' '; i++; } if (src[i] !== '\n') out[i] = ' '; i++; } i++; }
    else if (c === "'") { i++; while (i < n && src[i] !== "'") { if (src[i] === '\\') { out[i] = ' '; i++; } out[i] = ' '; i++; } i++; }
    else i++;
  }
  return out.join('');
}

// Like maskJava, but string contents are kept (only comments are blanked).
export function stripComments(src) {
  const masked = maskJava(src);
  const out = src.split('');
  // positions where masked differs from src because of a comment are those outside string literals: re-derive by scanning strings.
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') out[i++] = ' '; }
    else if (c === '/' && d === '*') { while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] !== '\n') out[i] = ' '; i++; } if (i < n) { out[i] = out[i + 1] = ' '; i += 2; } }
    else if (c === '"' && src.startsWith('"""', i)) { i += 3; while (i < n && !src.startsWith('"""', i)) i++; i += 3; }
    else if (c === '"') { i++; while (i < n && src[i] !== '"') { if (src[i] === '\\') i++; i++; } i++; }
    else if (c === "'") { i++; while (i < n && src[i] !== "'") { if (src[i] === '\\') i++; i++; } i++; }
    else i++;
  }
  void masked;
  return out.join('');
}

export function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

// The index of the bracket that closes the one at `open` (in masked text).
export function matchClose(masked, open) {
  const o = masked[open];
  const c = { '(': ')', '{': '}', '[': ']' }[o];
  let depth = 0;
  for (let i = open; i < masked.length; i++) {
    if (masked[i] === o) depth++;
    else if (masked[i] === c) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// ---- reporting ------------------------------------------------------------------------------------------------------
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

// A temp port root holding copies of the named port files (`forge/src/...`) taken from `from` (default: the real tree).
export function tempPortRoot(files, from = repoRoot) {
  const root = tmpDir('t6-plant');
  for (const f of files) {
    const src = path.join(from, f);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(root, f);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  return root;
}

// A temp port root holding the UPSTREAM bytes of the named upstream-form files (`src/...`), laid out as forge/src/...: an unported tree in miniature.
export function tempUpstreamRoot(rels) {
  const up = upstreamView();
  const root = tmpDir('t6-unported');
  for (const rel of rels) {
    const b = up.buf(rel);
    if (!b) continue;
    const dst = path.join(root, 'forge', rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, b);
  }
  return root;
}

// Edit a text file of a temp root; the edit must change something, or the plant is void.
export function plantEdit(root, rel, fn) {
  const p = path.join(root, rel);
  const before = fs.readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) throw new Error(`plant did not change ${path.basename(rel)}`);
  fs.writeFileSync(p, after);
}

export function emit(lines, ok, okLine, label) {
  for (const l of lines.slice(0, 40)) console.log(l);
  if (lines.length > 40) console.log(`... ${lines.length - 40} more`);
  if (ok) console.log(okLine); else console.log(`${label} FAILED ${lines.length} finding(s)`);
  return ok ? 0 : 1;
}
