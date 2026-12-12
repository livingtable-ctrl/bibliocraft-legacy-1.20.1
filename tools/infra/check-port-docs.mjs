// G16: port/ holds the plan: PLAN.md, API-DELTA.md, tools/measure-delta.mjs, tests/COVERAGE.md and every task ledger (26 entries
// are required), each byte-identical to the coordinator-accepted copy whose sha256 is listed in port/LEDGER-SHAS.txt. A ledger is
// compared as accepted: running it ticks boxes and writes EVIDENCE lines, so those two things are normalised before hashing (the
// CHECK, EXPECT and text lines must be byte-identical).
// check() has 13 conditions, each on one line marked `// cond:<name>`; tools/infra/mutation-sweep.mjs removes one at a time and the
// control must then print CONTROL FAILED: count (!== 26), named-PLAN, named-API-DELTA, named-measure-delta, named-COVERAGE,
// planned (the listed ledger set must equal the ledger column of the PLAN.md dispatch table, both ways), foreign (a listed path that is neither one of the 4 named files nor tasks/<dir>/GATES.md, <dir> = letters, digits, _ and -), format (a line that is not
// "<64 hex> <path>"), duplicate (a path listed twice, case-insensitively), unlisted (a tasks/*/GATES.md on disk that is not listed),
// missing (a listed file absent), sha (sha256 differs), doc (a named doc missing or under 100 bytes).
// A missing LEDGER-SHAS.txt makes listed() throw and the script exit non-zero (it fails closed).
// --control (16 cases, each requires its own exact message): (1) one changed byte in a ledger; (2) the measure-delta line deleted;
// (3-6) the PLAN.md / API-DELTA.md / measure-delta / COVERAGE line replaced by a duplicate of T4's line; (7) the COVERAGE line
// replaced by a hashed ../outside.md line; (8) a 27-line file with a listed 23rd ledger; (9) a junk line; (10) a path listed twice;
// (11) a ledger on disk that is not listed; (12) a listed ledger missing from disk; (13) PLAN.md under 100 bytes; (14) T5's line
// replaced by a hashed tasks/../GATES.md line (foreign); (15) T5 deleted and its line replaced by a hashed T99 ledger that exists (planned); (16) PLAN.md without its dispatch markers, its listed sha updated
// ("PLAN.md has no dispatch table, so the ledger set cannot be checked").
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

const LINE = /^([0-9a-f]{64})\s+\*?(\S+)$/;
const NAMED = ['PLAN.md', 'API-DELTA.md', 'tools/measure-delta.mjs', 'tests/COVERAGE.md'];
const LEDGER = /^tasks\/[A-Za-z0-9][A-Za-z0-9_-]*\/GATES\.md$/;

export function listed(portDir) {
  const out = [];
  for (const line of fs.readFileSync(path.join(portDir, 'LEDGER-SHAS.txt'), 'utf8').split(/\r?\n/)) {
    const m = LINE.exec(line);
    if (m) out.push([m[1], m[2]]);
  }
  return out;
}

const unparsed = (portDir) => fs.readFileSync(path.join(portDir, 'LEDGER-SHAS.txt'), 'utf8').split(/\r?\n/)
  .map((l, i) => [i + 1, l]).filter(([, l]) => l.trim() !== '' && !LINE.test(l));

// the ledger column of the PLAN.md dispatch table (the markers and row filter of plan/tools/check-plan.mjs; the ledger is the last column, which is its c[10])
export function planned(portDir) {
  const f = path.join(portDir, 'PLAN.md');
  const m = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').match(/<!-- dispatch:start -->\n?([\s\S]*?)\n?<!-- dispatch:end -->/) : null;
  if (!m) return null;
  return m[1].split('\n').filter((l) => /^\| T\d+ \|/.test(l)).map((l) => l.split(' | ').pop().replace(/^\s*\|?\s*|\s*\|\s*$/g, '').replace(/`/g, '').trim());
}

const plannedProblems = (plan, mine) => (plan === null ? ['PLAN.md has no dispatch table, so the ledger set cannot be checked'] : [
  ...plan.filter((r) => !mine.includes(r)).map((r) => `${r} is in the PLAN dispatch table but not listed in LEDGER-SHAS.txt`),
  ...mine.filter((r) => !plan.includes(r)).map((r) => `${r} is listed in LEDGER-SHAS.txt but not in the PLAN dispatch table`),
]);

const ledgersOnDisk = (portDir) => {
  const base = path.join(portDir, 'tasks');
  return fs.existsSync(base) ? fs.readdirSync(base).map((d) => `tasks/${d}/GATES.md`).filter((r) => fs.existsSync(path.join(portDir, r))) : [];
};

// Each listed file must hash to its listed sha256 (a ledger after normalising its boxes and EVIDENCE lines only: those two
// are the only lines running a ledger changes, so no CHECK, EXPECT, INPUTS or text line can be masked). The accepted
// ledgers are fixed points of the normaliser, which the control asserts, so no second table of shas is needed.
export function check(portDir) {
  const problems = [];
  const entries = listed(portDir);
  const has = (r) => entries.some(([, x]) => x === r);
  for (const [n, l] of unparsed(portDir)) problems.push(`LEDGER-SHAS.txt line ${n} cannot be parsed: ${l}`); // cond:format
  if (entries.length !== 26) problems.push(`LEDGER-SHAS.txt lists ${entries.length} files, expected 26: 22 ledgers, tests/COVERAGE.md, PLAN.md, API-DELTA.md and tools/measure-delta.mjs`); // cond:count
  if (!has('PLAN.md')) problems.push('LEDGER-SHAS.txt has no line for PLAN.md'); // cond:named-PLAN
  if (!has('API-DELTA.md')) problems.push('LEDGER-SHAS.txt has no line for API-DELTA.md'); // cond:named-API-DELTA
  if (!has('tools/measure-delta.mjs')) problems.push('LEDGER-SHAS.txt has no line for tools/measure-delta.mjs'); // cond:named-measure-delta
  if (!has('tests/COVERAGE.md')) problems.push('LEDGER-SHAS.txt has no line for tests/COVERAGE.md'); // cond:named-COVERAGE
  for (const [, r] of entries) if (!NAMED.includes(r) && !LEDGER.test(r)) problems.push(`LEDGER-SHAS.txt lists ${r}, which is neither a named file nor a tasks/<dir>/GATES.md ledger`); // cond:foreign
  const plan = planned(portDir);
  const mine = entries.map(([, x]) => x).filter((x) => LEDGER.test(x));
  problems.push(...plannedProblems(plan, mine)); // cond:planned
  const low = entries.map(([, x]) => x.toLowerCase());
  for (const r of new Set(entries.map(([, x]) => x).filter((x, i) => low.indexOf(x.toLowerCase()) !== i))) problems.push(`LEDGER-SHAS.txt lists ${r} twice`); // cond:duplicate
  for (const r of ledgersOnDisk(portDir)) if (!has(r)) problems.push(`${r} is on disk but not listed in LEDGER-SHAS.txt`); // cond:unlisted
  for (const [want, rel] of entries) {
    const f = path.join(portDir, rel);
    const exists = fs.existsSync(f);
    if (!exists) problems.push(`${rel}: missing`); // cond:missing
    if (exists && sha(normalise(rel, fs.readFileSync(f))) !== want) problems.push(`${rel}: sha256 differs from the accepted copy`); // cond:sha
  }
  for (const f of NAMED) if (!fs.existsSync(path.join(portDir, f)) || fs.statSync(path.join(portDir, f)).size < 100) problems.push(`${f}: missing or empty`); // cond:doc
  return problems;
}

function controlCases() {
  const t = tmpDir('portdocs-control');
  try {
    const port = path.join(t, 'port');
    const w = (rel, data) => { fs.mkdirSync(path.dirname(path.join(port, rel)), { recursive: true }); fs.writeFileSync(path.join(port, rel), data); };
    const ledger = '# Gates\n\n- [ ] G1: x\n  CHECK: node x\n  EXPECT: y\n  EVIDENCE: pending\n';
    const body = 'x'.repeat(200);
    const table = Array.from({ length: 22 }, (_, i) => `| T${i + 1} | x | B | 0 | \`**\` | none | mechanical | Sonnet / medium | 1 | none | \`tasks/T${i + 1}-x/GATES.md\` |`).join('\n');
    const plan = `${body}\n<!-- dispatch:start -->\n${table}\n\nTotal: 22 tasks, 22 pd.\n<!-- dispatch:end -->\n`;
    const files = [['tests/COVERAGE.md', body], ['PLAN.md', plan], ['API-DELTA.md', body], ['tools/measure-delta.mjs', body]];
    for (let i = 1; i <= 22; i++) files.push([`tasks/T${i}-x/GATES.md`, ledger]);
    for (const [r, d] of files) w(r, d);
    const clean = files.map(([r, d]) => `${sha(Buffer.from(d))}  ${r}`);
    const shaOf = (r) => sha(Buffer.from(files.find(([x]) => x === r)[1]));
    const writeShas = (lines) => fs.writeFileSync(path.join(port, 'LEDGER-SHAS.txt'), lines.join('\n') + '\n');
    writeShas(clean);
    const fixedPoints = files.filter(([r]) => /GATES/.test(r)).every(([r, d]) => normalise(r, Buffer.from(d)).equals(Buffer.from(d)));
    const pre = check(port).length === 0 && fixedPoints;
    // a run ledger (ticked, with evidence) still passes
    w('tasks/T1-x/GATES.md', ledger.replace('[ ]', '[x]').replace('pending', 'automatic-evidence=v1; exit=0'));
    const ran = check(port).length === 0;
    if (!pre || !ran) return { precondition: `clean ${pre}, run ledger ${ran}` };
    const msgs = () => check(port);
    const cases = [];
    // (1) one changed byte in a CHECK line
    w('tasks/T1-x/GATES.md', ledger.replace('node x', 'node y'));
    cases.push(['a ledger copy with one changed byte is refused', msgs().some((p) => p.includes('T1-x') && p.includes('differs'))]);
    w('tasks/T1-x/GATES.md', ledger);
    // (2) the measure-delta line deleted
    writeShas(clean.filter((l) => !l.endsWith('tools/measure-delta.mjs')));
    cases.push(['LEDGER-SHAS.txt with the measure-delta line deleted is refused (expected 26)', msgs().some((p) => p.includes('lists 25 files, expected 26'))]);
    // (3-6) 26 lines again, a named line replaced by a duplicate of T4's line
    const t4 = clean.find((l) => l.endsWith('tasks/T4-x/GATES.md'));
    for (const name of ['PLAN.md', 'API-DELTA.md', 'tools/measure-delta.mjs', 'tests/COVERAGE.md']) {
      writeShas(clean.map((l) => (l.endsWith('  ' + name) ? t4 : l)));
      cases.push([`a 26-line LEDGER-SHAS.txt with the ${name} line replaced by a duplicate is refused: "has no line for ${name}"`, listed(port).length === 26 && msgs().includes(`LEDGER-SHAS.txt has no line for ${name}`) && !msgs().some((p) => p.includes('expected 26'))]);
    }
    // (7) the COVERAGE line replaced by a correctly hashed line for a file outside port/
    fs.writeFileSync(path.join(t, 'outside.md'), body);
    writeShas(clean.map((l) => (l.endsWith('  tests/COVERAGE.md') ? `${sha(Buffer.from(body))}  ../outside.md` : l)));
    cases.push(['a hashed ../outside.md line in place of the COVERAGE line is refused: "lists ../outside.md, which is neither..."', msgs().some((p) => p.startsWith('LEDGER-SHAS.txt lists ../outside.md, which is neither'))]);
    // (8) a 27-line file with a listed 23rd ledger (it exists and is correctly hashed)
    w('tasks/T23-x/GATES.md', ledger);
    writeShas([...clean, `${sha(Buffer.from(ledger))}  tasks/T23-x/GATES.md`]);
    cases.push(['a 27-line LEDGER-SHAS.txt (a listed 23rd ledger) is refused: "lists 27 files, expected 26"', msgs().some((p) => p.includes('lists 27 files, expected 26'))]);
    fs.rmSync(path.join(port, 'tasks/T23-x'), { recursive: true });
    // (9) a junk line
    writeShas([...clean, 'this line is not a sha line']);
    cases.push(['a junk line is refused: "line 27 cannot be parsed"', msgs().some((p) => p.startsWith('LEDGER-SHAS.txt line 27 cannot be parsed: this line is not a sha line'))]);
    // (10) a path listed twice (T5's line replaced by T4's)
    writeShas(clean.map((l) => (l.endsWith('tasks/T5-x/GATES.md') ? t4 : l)));
    cases.push(['a path listed twice (T5\'s line replaced by a duplicate of T4\'s) is refused: "lists tasks/T4-x/GATES.md twice"', msgs().includes('LEDGER-SHAS.txt lists tasks/T4-x/GATES.md twice')]);
    // (11) a ledger on disk that is not listed (all 26 clean lines are present, so only this check can catch it)
    writeShas(clean);
    w('tasks/T99-x/GATES.md', ledger);
    cases.push(['a ledger on disk that is not listed is refused: "tasks/T99-x/GATES.md is on disk but not listed"', msgs().includes('tasks/T99-x/GATES.md is on disk but not listed in LEDGER-SHAS.txt')]);
    fs.rmSync(path.join(port, 'tasks/T99-x'), { recursive: true });
    // (12) a listed ledger missing from disk
    fs.rmSync(path.join(port, 'tasks/T3-x'), { recursive: true });
    cases.push(['a listed ledger missing from disk is refused: "tasks/T3-x/GATES.md: missing"', msgs().includes('tasks/T3-x/GATES.md: missing')]);
    w('tasks/T3-x/GATES.md', ledger);
    // (13) PLAN.md shrunk below 100 bytes (its listed sha is updated so only the size rule can fire)
    w('PLAN.md', 'short');
    writeShas(clean.map((l) => (l.endsWith('  PLAN.md') ? `${sha(Buffer.from('short'))}  PLAN.md` : l)));
    cases.push(['PLAN.md shrunk below 100 bytes is refused: "PLAN.md: missing or empty"', msgs().includes('PLAN.md: missing or empty')]);
    // (14) T5 deleted, its line replaced by a hashed tasks/../GATES.md line
    w('PLAN.md', plan);
    fs.rmSync(path.join(port, 'tasks/T5-x'), { recursive: true });
    w('GATES.md', ledger);
    writeShas(clean.map((l) => (l.endsWith('tasks/T5-x/GATES.md') ? `${sha(Buffer.from(ledger))}  tasks/../GATES.md` : l)));
    cases.push(['a hashed tasks/../GATES.md line in place of a deleted ledger is refused: "lists tasks/../GATES.md, which is neither..."', msgs().some((p) => p.startsWith('LEDGER-SHAS.txt lists tasks/../GATES.md, which is neither'))]);
    // (15) T5 deleted, its line replaced by a hashed T99 ledger that exists
    w('tasks/T99-x/GATES.md', ledger);
    writeShas(clean.map((l) => (l.endsWith('tasks/T5-x/GATES.md') ? `${sha(Buffer.from(ledger))}  tasks/T99-x/GATES.md` : l)));
    cases.push(['T5 deleted and its line replaced by a hashed T99 ledger is refused by the dispatch-table check: "tasks/T5-x/GATES.md is in the PLAN dispatch table but not listed"', msgs().includes('tasks/T5-x/GATES.md is in the PLAN dispatch table but not listed in LEDGER-SHAS.txt') && msgs().includes('tasks/T99-x/GATES.md is listed in LEDGER-SHAS.txt but not in the PLAN dispatch table')]);
    // (16) PLAN.md without its dispatch markers (long enough, its listed sha updated), everything else clean
    fs.rmSync(path.join(port, 'tasks/T99-x'), { recursive: true });
    w('tasks/T5-x/GATES.md', ledger);
    fs.rmSync(path.join(port, 'GATES.md'));
    const noTable = body + '\nno dispatch table here\n';
    w('PLAN.md', noTable);
    writeShas(clean.map((l) => (l.endsWith('  PLAN.md') ? `${sha(Buffer.from(noTable))}  PLAN.md` : l)));
    cases.push(['a PLAN.md without its dispatch markers (sha updated) is refused: "PLAN.md has no dispatch table, so the ledger set cannot be checked"', msgs().length === 1 && msgs()[0] === 'PLAN.md has no dispatch table, so the ledger set cannot be checked']);
    return { cases };
  } finally { rmDir(t); }
}

const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  const r = controlCases();
  if (r.precondition) { console.log(`CONTROL FAILED precondition (${r.precondition})`); process.exitCode = 1; } else process.exitCode = reportControl('check-port-docs', r.cases, 16);
} else {
  const port = path.join(repoRoot, 'port');
  const problems = check(port);
  if (problems.length) { console.log('PORT DOCS FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`PORT DOCS OK ${listed(port).length} files match LEDGER-SHAS.txt (ledgers compared as accepted: boxes and EVIDENCE normalised), PLAN.md, API-DELTA.md, tests/COVERAGE.md and tools/measure-delta.mjs present`);
}
