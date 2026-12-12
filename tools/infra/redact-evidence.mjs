// G14 (R16 ruling): the unlazy checker writes `cwd=<absolute path>` into every ledger evidence line; this script
// replaces it with `cwd=<project root>` after each run.
//   node tools/infra/redact-evidence.mjs            redact every ledger (port/tasks/*/GATES.md, GATES.md files elsewhere)
//   node tools/infra/redact-evidence.mjs --check    fail if any evidence line still holds another cwd value
//   node tools/infra/redact-evidence.mjs --control
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, tmpDir, rmDir } from './lib.mjs';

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
export const redact = (text) => text.split(/(\r?\n)/).map((l) => (isEvidence(l) ? l.replace(FIELD, PLACEHOLDER) : l)).join('');

function checkAll(root) {
  const problems = [];
  for (const f of ledgers(root)) {
    const bad = unredacted(fs.readFileSync(f, 'utf8'));
    if (bad.length) problems.push(`${path.relative(root, f)}: ${bad.length} unredacted cwd field(s)`);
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
    process.exit(reportControl('redact-evidence', [['planted unredacted cwd fields are caught', caught], ['redaction clears them and keeps the rest of the line', fixed]]));
  } finally { rmDir(t); }
}
if (argv.includes('--check')) {
  const problems = checkAll(repoRoot);
  if (problems.length) { console.log('REDACTION FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`REDACTION OK ${ledgers(repoRoot).length} ledger(s), every cwd field is <project root>`);
} else {
  let n = 0;
  for (const f of ledgers(repoRoot)) {
    const text = fs.readFileSync(f, 'utf8');
    const next = redact(text);
    if (next !== text) { fs.writeFileSync(f, next); n++; }
  }
  console.log(`redacted ${n} ledger(s)`);
}
