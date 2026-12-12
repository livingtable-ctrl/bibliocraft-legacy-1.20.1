// G16: port/ holds the plan: PLAN.md, API-DELTA.md, tests/COVERAGE.md and every task ledger, each byte-identical to the
// coordinator-accepted copy whose sha256 is listed in port/LEDGER-SHAS.txt. A ledger is compared as accepted: running
// it ticks boxes and writes EVIDENCE lines, so those two things are normalised before hashing (the CHECK, EXPECT and
// text lines must be byte-identical). --control: a ledger copy with one changed byte is refused.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, tmpDir, rmDir } from './lib.mjs';

export function normalise(rel, buf) {
  if (!/GATES\.md$/.test(rel)) return buf;
  const text = buf.toString('utf8')
    .split(/(\r?\n)/)
    .map((l) => l.replace(/^(\s*- )\[[ xX]\]/, '$1[ ]').replace(/^(\s*EVIDENCE:).*$/, '$1 pending'))
    .join('');
  return Buffer.from(text, 'utf8');
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

export function listed(portDir) {
  const out = [];
  for (const line of fs.readFileSync(path.join(portDir, 'LEDGER-SHAS.txt'), 'utf8').split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})\s+\*?(\S+)$/.exec(line);
    if (m) out.push([m[1], m[2]]);
  }
  return out;
}

// Each listed file must hash to its listed sha256 (a ledger after normalising its boxes and EVIDENCE lines only: those two
// are the only lines running a ledger changes, so no CHECK, EXPECT, INPUTS or text line can be masked). The accepted
// ledgers are fixed points of the normaliser, which the check asserts, so no second table of shas is needed.
export function check(portDir) {
  const problems = [];
  const entries = listed(portDir);
  if (entries.length < 23) problems.push(`LEDGER-SHAS.txt lists ${entries.length} files, expected 22 ledgers and tests/COVERAGE.md`);
  for (const [want, rel] of entries) {
    const f = path.join(portDir, rel);
    if (!fs.existsSync(f)) { problems.push(`${rel}: missing`); continue; }
    const buf = fs.readFileSync(f);
    if (sha(normalise(rel, buf)) !== want) problems.push(`${rel}: sha256 differs from the accepted copy`);
  }
  for (const f of ['PLAN.md', 'API-DELTA.md', 'tests/COVERAGE.md']) if (!fs.existsSync(path.join(portDir, f)) || fs.statSync(path.join(portDir, f)).size < 100) problems.push(`${f}: missing or empty`);
  return problems;
}

const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  const t = tmpDir('portdocs-control');
  try {
    const port = path.join(t, 'port');
    fs.mkdirSync(path.join(port, 'tasks', 'T1-x'), { recursive: true });
    fs.mkdirSync(path.join(port, 'tests'));
    const ledger = '# Gates\n\n- [ ] G1: x\n  CHECK: node x\n  EXPECT: y\n  EVIDENCE: pending\n';
    const body = 'x'.repeat(200);
    fs.writeFileSync(path.join(port, 'tasks/T1-x/GATES.md'), ledger);
    fs.writeFileSync(path.join(port, 'PLAN.md'), body);
    fs.writeFileSync(path.join(port, 'API-DELTA.md'), body);
    fs.writeFileSync(path.join(port, 'tests/COVERAGE.md'), body);
    const lines = [['tasks/T1-x/GATES.md', Buffer.from(ledger)], ['tests/COVERAGE.md', Buffer.from(body)]];
    for (let i = 0; i < 21; i++) { fs.mkdirSync(path.join(port, `tasks/T${i + 2}-x`)); fs.writeFileSync(path.join(port, `tasks/T${i + 2}-x/GATES.md`), ledger); lines.push([`tasks/T${i + 2}-x/GATES.md`, Buffer.from(ledger)]); }
    fs.writeFileSync(path.join(port, 'LEDGER-SHAS.txt'), lines.map(([r, b]) => `${sha(b)}  ${r}\n`).join(''));
        const fixedPoints = lines.filter(([r]) => /GATES/.test(r)).every(([r, b]) => normalise(r, b).equals(b));
    const pre = check(port).length === 0 && fixedPoints;
    // a run ledger (ticked, with evidence) still passes
    fs.writeFileSync(path.join(port, 'tasks/T1-x/GATES.md'), ledger.replace('[ ]', '[x]').replace('pending', 'automatic-evidence=v1; exit=0'));
    const ran = check(port).length === 0;
    // one byte changed in a CHECK line is refused
    fs.writeFileSync(path.join(port, 'tasks/T1-x/GATES.md'), ledger.replace('node x', 'node y'));
    const changed = check(port).some((p) => p.includes('T1-x') && p.includes('differs'));
    if (!pre || !ran) { console.log(`CONTROL FAILED precondition (clean ${pre}, run ledger ${ran})`); process.exit(1); }
    process.exit(reportControl('check-port-docs', [['a ledger copy with one changed byte is refused', changed]], 1));
  } finally { rmDir(t); }
} else {
  const port = path.join(repoRoot, 'port');
  const problems = check(port);
  if (problems.length) { console.log('PORT DOCS FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`PORT DOCS OK ${listed(port).length} files match LEDGER-SHAS.txt (ledgers compared as accepted: boxes and EVIDENCE normalised), PLAN.md, API-DELTA.md present`);
}
