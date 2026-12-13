// Shared helpers of the T3 lint tools (silent-override.mjs, residue.mjs). Node only, no dependencies.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// `--root <dir>` (used by the controls) replaces the repository root, so a control can build a small forge/src tree in a temp folder.
const rootArg = process.argv.indexOf('--root'); // read before parseArgs so lib can be imported first
export const repoRoot = rootArg >= 0 ? path.resolve(process.argv[rootArg + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const PKG = 'com/github/minecraftschurlimods/bibliocraft/';
export const DEFAULT_SCAN = 'forge/src';

export function walkJava(p, out = []) {
  const st = fs.statSync(p);
  if (st.isFile()) { if (p.endsWith('.java')) out.push(p); return out; }
  for (const e of fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name === '.git' || e.name === 'build' || e.name === 'node_modules') continue;
    walkJava(path.join(p, e.name), out);
  }
  return out;
}

// Files to scan: the arguments (files or directories), else forge/src of the repository (working tree, so uncommitted files count).
export function targetFiles(paths) {
  const roots = paths.length ? paths.map((p) => path.resolve(p)) : [path.join(repoRoot, DEFAULT_SCAN)];
  const out = [];
  for (const r of roots) {
    if (!fs.existsSync(r)) throw new Error(`no such file or directory: ${path.relative(repoRoot, r) || r}`);
    walkJava(r, out);
  }
  return out;
}

export const displayPath = (abs) => {
  const rel = path.relative(repoRoot, abs).split(path.sep).join('/');
  return rel.startsWith('..') || path.isAbsolute(rel) ? path.basename(abs) : rel;
};

function git(args) { return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 1 << 28 }); }

// The Java files of a commit's src/{main,api,data,test}/java trees, as [shortName, text] (the layout of upstream at git 52b2346).
export function upstreamFiles(sha) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) throw new Error(`not a commit id: ${sha}`);
  const full = git(['rev-parse', '--verify', `${sha}^{commit}`]).trim();
  const names = git(['ls-tree', '-r', '--name-only', full]).split('\n').filter((n) => /^src\/(main|api|data|test)\/java\/.*\.java$/.test(n)).sort();
  return names.map((n) => [n.replace(/^src\/(\w+)\/java\//, '$1:').replace(PKG, ''), git(['show', `${full}:${n}`])]);
}

export const tmpDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
export const rmDir = (d) => fs.rmSync(d, { recursive: true, force: true });

// A control run prints one line per case and `CONTROL OK <n>/<m> <noun>` (the ledger's expected text), exit code 0 only if every case passed.
export function reportControl(noun, cases) {
  let pass = 0;
  for (const [name, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (ok) pass++; }
  const good = pass === cases.length && cases.length > 0;
  console.log(`${good ? 'CONTROL OK' : 'CONTROL FAILED'} ${pass}/${cases.length} ${noun}`);
  return good ? 0 : 1;
}

export function lineOf(text, index) {
  let n = 1;
  for (let i = text.indexOf('\n'); i >= 0 && i < index; i = text.indexOf('\n', i + 1)) n++;
  return n;
}

// The Java files a ledger owns: the globs of its OWNS: line matched against every Java file of forge/src (`**` any depth, `*` inside one folder).
export function ownedFiles(gatesPath) {
  const text = fs.readFileSync(path.resolve(gatesPath), 'utf8');
  const line = text.split(/\r?\n/).find((x) => x.startsWith('OWNS:'));
  if (!line) throw new Error(`no OWNS: line in ${gatesPath}`);
  const globs = line.slice(5).split(',').map((s) => s.trim()).filter(Boolean);
  const toRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + (g.endsWith('/') ? '.*' : '') + '$');
  const res = globs.map(toRe);
  const all = walkJava(path.join(repoRoot, DEFAULT_SCAN));
  const owned = all.filter((f) => { const rel = path.relative(repoRoot, f).split(path.sep).join('/'); return res.some((r) => r.test(rel)); });
  if (!owned.length) throw new Error(`the OWNS: line of ${path.basename(path.dirname(path.resolve(gatesPath)))} matches no Java file under ${DEFAULT_SCAN}: a moved package or a typo in a glob would otherwise pass unchecked`);
  return owned;
}

// The command line: known flags only (a typo such as --owns-form is an error, never a silent pass). Flags with a value: --owns-from, --plant, --upstream, --compare, --root.
const FLAGS = { '--all': 0, '--control': 0, '--owns-from': 1, '--plant': 1, '--upstream': 1, '--compare': 1, '--root': 1 };
export function parseArgs(argv) {
  const flags = {}, paths = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { paths.push(a); continue; }
    if (!(a in FLAGS)) throw new Error(`unknown option ${a}`);
    if (FLAGS[a]) { if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error(`${a} needs a value`); flags[a] = argv[++i]; } else flags[a] = true;
  }
  return { flags, paths };
}
