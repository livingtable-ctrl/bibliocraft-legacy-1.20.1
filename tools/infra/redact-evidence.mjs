// G14 (R16 ruling): the unlazy checker writes `cwd=<absolute path>` into every ledger evidence line; this script
// replaces it with `cwd=<project root>` after each run.
//   node tools/infra/redact-evidence.mjs            redact every ledger (port/tasks/*/GATES.md, GATES.md files elsewhere)
//   node tools/infra/redact-evidence.mjs --check    fail if any evidence line still holds another cwd value
//   node tools/infra/redact-evidence.mjs --control
import fs from 'node:fs';
import path from 'node:path';
import { needles, repoRoot, reportControl, scanBuffer, tmpDir, rmDir, exitClean } from './lib.mjs';

const PLACEHOLDER = 'cwd=<project root>';
const FIELD = /cwd=([^;\r\n]*)/g;

export function ledgers(root) {
  const out = [];
  const base = path.join(root, 'port', 'tasks');
  if (fs.existsSync(base)) for (const d of fs.readdirSync(base)) { const f = path.join(base, d, 'GATES.md'); if (fs.existsSync(f)) out.push(f); }
  for (const f of ['GATES.md', path.join('port', 'GATES.md')]) if (fs.existsSync(path.join(root, f))) out.push(path.join(root, f));
  return out;
}

const isEvidence = (line) => /^\s*EVIDENCE:/.test(line);
export function unredacted(text) {
  const bad = [];
  for (const line of text.split(/\r?\n/)) if (isEvidence(line)) for (const m of line.matchAll(FIELD)) if (m[0] !== PLACEHOLDER) bad.push(m[0]);
  return bad;
}
// the owner's username or a local user path in ANY field of an evidence line (shell=, path=, ...), by the same needles scan-paths uses
export function leaked(text, ns = needles()) {
  const bad = [];
  for (const line of text.split(/\r?\n/)) if (isEvidence(line) && scanBuffer(Buffer.from(line), '', ns).length) bad.push(line.slice(0, 40));
  return bad;
}
export const redact = (text) => text.split(/(\r?\n)/).map((l) => (isEvidence(l) ? l.replace(FIELD, PLACEHOLDER) : l)).join('');

function checkAll(root) {
  const problems = [];
  for (const f of ledgers(root)) {
    const bad = unredacted(fs.readFileSync(f, 'utf8'));
    if (bad.length) problems.push(`${path.relative(root, f)}: ${bad.length} unredacted cwd field(s)`);
    const lk = leaked(fs.readFileSync(f, 'utf8'));
    if (lk.length) problems.push(`${path.relative(root, f)}: ${lk.length} evidence line(s) hold the username or a local user path outside cwd=`);
  }
  return problems;
}

const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  const t = tmpDir('redact-control');
  try {
    const dir = path.join(t, 'port', 'tasks', 'T0-x');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'GATES.md');
    const line = (cwd) => `- [x] G1: x\n  CHECK: node x\n  EVIDENCE: automatic-evidence=v1; exit=0; shell=cmd.exe; cwd=${cwd}; path=x\n`;
    fs.writeFileSync(f, line('C:\\Some\\Absolute\\Dir') + line('/c/some/other/dir') + line('<project root>'));
    const caught = checkAll(t).length === 1 && unredacted(fs.readFileSync(f, 'utf8')).length === 2;
    fs.writeFileSync(f, redact(fs.readFileSync(f, 'utf8')));
    const fixed = checkAll(t).length === 0 && fs.readFileSync(f, 'utf8').includes('path=x');
    // a username in a NON-cwd field (shell=, path=) is not masked by redaction and --check (G14) fails on it. The planted value is
    // the real username from the environment, the form scan-paths catches; it is only ever written into this temp folder.
    const planted = needles().find((n) => n.length >= 3 && !n.includes('/') && !n.includes('\\')) || '';
    const g = path.join(dir, 'GATES.md');
    fs.writeFileSync(g, `- [x] G1: x\n  CHECK: node x\n  EVIDENCE: automatic-evidence=v1; cwd=C:\\abs; shell=c:/users/${planted}/sh; path=x\n`);
    fs.writeFileSync(g, redact(fs.readFileSync(g, 'utf8')));
    const after = fs.readFileSync(g, 'utf8');
    const stillThere = planted !== '' && after.includes(`shell=c:/users/${planted}/sh`) && after.includes('cwd=<project root>');
    const caught3 = stillThere && checkAll(t).length === 1 && checkAll(t)[0].includes('outside cwd=');
    fs.writeFileSync(g, after.replace(`c:/users/${planted}`, '<x>'));
    const cleanPasses = checkAll(t).length === 0;
    // the same in path= (not shell=): redaction leaves it and --check fails on it too
    fs.writeFileSync(g, `- [x] G1: x\n  CHECK: node x\n  EVIDENCE: automatic-evidence=v1; cwd=C:\\abs; shell=cmd.exe; path=c:/users/${planted}/p\n`);
    fs.writeFileSync(g, redact(fs.readFileSync(g, 'utf8')));
    const afterPath = fs.readFileSync(g, 'utf8');
    const caughtPath = planted !== '' && afterPath.includes(`path=c:/users/${planted}/p`) && checkAll(t).length === 1 && checkAll(t)[0].includes('outside cwd=');
    exitClean(t, reportControl('redact-evidence', [['planted unredacted cwd fields are caught', caught], ['redaction clears them and keeps the rest of the line', fixed], ['a username in a non-cwd evidence field (shell= and, separately, path=) survives redaction and makes --check (G14) fail; with it removed --check passes', caught3 && caughtPath && cleanPasses]]));
  } finally { rmDir(t); }
}
if (argv.includes('--check')) {
  const problems = checkAll(repoRoot);
  if (problems.length) { console.log('REDACTION FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`REDACTION OK ${ledgers(repoRoot).length} ledger(s), every cwd field is <project root> and no evidence line holds the username or a local user path`);
} else {
  let n = 0;
  for (const f of ledgers(repoRoot)) {
    const text = fs.readFileSync(f, 'utf8');
    const next = redact(text);
    if (next !== text) { fs.writeFileSync(f, next); n++; }
  }
  console.log(`redacted ${n} ledger(s)`);
}
