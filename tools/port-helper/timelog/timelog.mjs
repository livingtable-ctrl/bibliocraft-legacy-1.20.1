// Per-rule time log (T5). One file per task, port/timelog/T<n>.md, one line per work session:
//   - <YYYY-MM-DD> | <rule id | OTHER (note)> | <minutes> | <sites> | <helper|javac-led|hand>
// Free text (title, prose, blank lines) is allowed, but a line that starts with "- " must be a session line, and a line that looks like one
// (starts with "* ", "+ ", "1. ", an indented "- ", or holds "YYYY-MM-DD |") is refused so no session is skipped silently.
// Other files in port/timelog than T<n>.md are refused. The report's catalogue is read from the first table after its marker only.
//   node tools/port-helper/timelog/timelog.mjs rules --from <codemod report>   the accepted ids equal the report's rule catalogue
//   node tools/port-helper/timelog/timelog.mjs check --task T<n>               one task's file
//   node tools/port-helper/timelog/timelog.mjs aggregate [--check]             build (or compare) port/TIMELOG.md
//   node tools/port-helper/timelog/timelog.mjs report --check <decision.md> [--plant] | report --control   see report.mjs (T21's figures)
//   node tools/port-helper/timelog/timelog.mjs --control                       planted faults, in a temp root
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpDir, rmDir } from '../../infra/lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
export const RULES = [
  'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K9',
  'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10', 'V11', 'V12',
  'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'X1',
];
export const WHO = ['helper', 'javac-led', 'hand'];
const LINE = /^- (\d{4}-\d{2}-\d{2}) \| (.+?) \| (\S+) \| (.+) \| (\S+)$/;
const MAX_MINUTES = 1440;
const norm = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const taskNum = (id) => Number(id.slice(1));

// The report's catalogue: table rows after the <!-- rule-catalogue --> marker whose first cell is a rule id.
export function reportRules(text) {
  const t = norm(text);
  const at = t.indexOf('<!-- rule-catalogue -->');
  if (at < 0) return null;
  const ids = [];
  for (const line of t.slice(at).split('\n').slice(1)) {
    if (!line.startsWith('|')) { if (ids.length) break; else continue; }
    const cell = /^\|([^|]*)\|/.exec(line)?.[1].trim();
    if (cell === undefined || cell === 'ID' || /^:?-+:?$/.test(cell)) continue;
    if (!/^[A-Z]+\d+$/.test(cell)) { ids.push(`BAD-ROW:${cell}`); continue; }
    ids.push(cell);
  }
  return ids;
}

export function parseLine(line) {
  const m = LINE.exec(line);
  if (!m) return { error: 'not "- <date> | <rule> | <minutes> | <sites> | <who>"' };
  const [, date, rule, minutes, sites, who] = m;
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return { error: `date ${date} is not a calendar date` };
  let id;
  if (RULES.includes(rule)) id = rule;
  else if (/^OTHER \([^()|]*\S[^()|]*\)$/.test(rule)) id = 'OTHER';
  else return { error: `rule "${rule}" is not a rule id of the report, nor OTHER (note)` };
  if (!/^[1-9]\d*$/.test(minutes) || Number(minutes) > MAX_MINUTES) return { error: `minutes "${minutes}" is not a whole number from 1 to ${MAX_MINUTES}` };
  if (!sites.trim()) return { error: 'sites is empty' };
  if (!WHO.includes(who)) return { error: `who "${who}" is not one of ${WHO.join(', ')}` };
  return { date, id, minutes: Number(minutes), sites, who };
}

function taskExists(root, task) {
  const dir = path.join(root, 'port', 'tasks');
  return fs.existsSync(dir) && fs.readdirSync(dir).some((n) => n.startsWith(`${task}-`));
}

// Returns { errors: [..], entries: [..] } for one task's file.
export function checkTask(root, task) {
  const errors = [];
  if (!/^T[1-9]\d*$/.test(task)) return { errors: [`"${task}" is not a task id like T5`], entries: [] };
  if (!taskExists(root, task)) errors.push(`task ${task} does not exist (no port/tasks/${task}-* folder)`);
  const file = path.join(root, 'port', 'timelog', `${task}.md`);
  if (!fs.existsSync(file)) return { errors: [...errors, `port/timelog/${task}.md is missing`], entries: [] };
  const lines = norm(fs.readFileSync(file, 'utf8')).split('\n');
  const head = /^# Time log (T[1-9]\d*)\b/.exec(lines[0] || '');
  if (!head) errors.push('line 1 is not "# Time log T<n> ..."');
  else if (head[1] !== task) errors.push(`line 1 names ${head[1]}, the file is ${task}`);
  const entries = [];
  lines.forEach((line, i) => {
    if (!line.startsWith('- ')) {
      if (/^\s*([-*+]|\d+[.)])(\s|$)/.test(line) || /\d{4}-\d{2}-\d{2}\s*\|/.test(line)) errors.push(`line ${i + 1}: looks like a session line but does not start with "- " (it would be skipped)`);
      return;
    }
    const r = parseLine(line.replace(/\s+$/, ''));
    if (r.error) errors.push(`line ${i + 1}: ${r.error}`); else entries.push(r);
  });
  if (!entries.length && !errors.length) errors.push('no session line: the task logged no work');
  return { errors, entries };
}

const key = (t) => (t.startsWith('?') ? Infinity : taskNum(t));
export function listTasks(root) {
  const dir = path.join(root, 'port', 'timelog');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).map((n) => /^(T[1-9]\d*)\.md$/.exec(n)?.[1] ?? `?${n}`).sort((a, b) => key(a) - key(b) || (a < b ? -1 : 1));
}

// Deterministic: sorted by catalogue order and task number, no dates of the build, LF only.
export function buildAggregate(root) {
  const tasks = listTasks(root);
  const byRule = new Map([...RULES, 'OTHER'].map((r) => [r, { sessions: 0, minutes: 0, who: Object.fromEntries(WHO.map((w) => [w, 0])) }]));
  const byTask = [];
  const errors = [];
  for (const task of tasks) {
    if (task.startsWith('?')) { errors.push(`port/timelog/${task.slice(1)} is not named T<n>.md, so it would be left out`); continue; }
    const { errors: e, entries } = checkTask(root, task);
    errors.push(...e.map((x) => `${task}: ${x}`));
    let minutes = 0;
    for (const en of entries) {
      const row = byRule.get(en.id);
      row.sessions++; row.minutes += en.minutes; row.who[en.who] += en.minutes; minutes += en.minutes;
    }
    byTask.push({ task, sessions: entries.length, minutes });
  }
  const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
  const out = [
    '# Port time log: minutes per rule',
    '',
    'Built by `node tools/port-helper/timelog/timelog.mjs aggregate` from `port/timelog/T<n>.md`; do not edit by hand (`aggregate --check` compares). T21 reads this for the codemod decision.',
    '',
    '## Minutes per rule',
    '',
    '| Rule | Sessions | Minutes | helper | javac-led | hand |',
    '|---|---|---|---|---|---|',
  ];
  for (const [r, v] of byRule) out.push(`| ${r} | ${v.sessions} | ${v.minutes} | ${v.who.helper} | ${v.who['javac-led']} | ${v.who.hand} |`);
  const all = [...byRule.values()];
  out.push(`| Total | ${sum(all, (v) => v.sessions)} | ${sum(all, (v) => v.minutes)} | ${sum(all, (v) => v.who.helper)} | ${sum(all, (v) => v.who['javac-led'])} | ${sum(all, (v) => v.who.hand)} |`);
  out.push('', '## Minutes per task', '', '| Task | Sessions | Minutes |', '|---|---|---|');
  for (const t of byTask) out.push(`| ${t.task} | ${t.sessions} | ${t.minutes} |`);
  out.push('');
  return { text: out.join('\n'), errors };
}

function cmdRules(args) {
  const i = args.indexOf('--from');
  if (i < 0 || !args[i + 1]) { console.log('usage: rules --from <report>'); return 2; }
  const file = path.resolve(args[i + 1]);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { console.log(`RULES MISMATCH: report not found`); return 1; }
  const ids = reportRules(fs.readFileSync(file, 'utf8'));
  if (!ids) { console.log('RULES MISMATCH: no <!-- rule-catalogue --> marker in the report'); return 1; }
  const missing = ids.filter((x) => !RULES.includes(x));
  const extra = RULES.filter((x) => !ids.includes(x));
  const dup = ids.filter((x, k) => ids.indexOf(x) !== k);
  if (missing.length || extra.length || dup.length) {
    console.log(`RULES MISMATCH: in report only [${missing}], in script only [${extra}], repeated in report [${dup}]`);
    return 1;
  }
  console.log(`RULES MATCH REPORT (${ids.length} ids + OTHER)`);
  return 0;
}

function cmdCheck(args) {
  const i = args.indexOf('--task');
  const task = args[i + 1];
  if (i < 0 || !task) { console.log('usage: check --task T<n>'); return 2; }
  const { errors, entries } = checkTask(ROOT, task);
  if (errors.length) { for (const e of errors) console.log(`TIMELOG FAIL ${task}: ${e}`); return 1; }
  console.log(`TIMELOG OK ${task} (${entries.length} sessions, ${entries.reduce((a, e) => a + e.minutes, 0)} min)`);
  return 0;
}

function cmdAggregate(args) {
  const { text, errors } = buildAggregate(ROOT);
  const file = path.join(ROOT, 'port', 'TIMELOG.md');
  if (errors.length) { for (const e of errors) console.log(`AGGREGATE FAIL ${e}`); return 1; }
  if (args.includes('--check')) {
    const have = fs.existsSync(file) ? norm(fs.readFileSync(file, 'utf8')) : null;
    if (have !== text) { console.log('AGGREGATE FAIL: port/TIMELOG.md differs from what aggregate builds (or is missing)'); return 1; }
    console.log('AGGREGATE OK');
    return 0;
  }
  fs.writeFileSync(file, text);
  console.log('AGGREGATE WRITTEN port/TIMELOG.md');
  return 0;
}

function control() {
  const dir = tmpDir('timelog-control');
  try {
    const root = path.join(dir, 'repo');
    fs.mkdirSync(path.join(root, 'port', 'tasks', 'T9-x'), { recursive: true });
    fs.mkdirSync(path.join(root, 'port', 'timelog'), { recursive: true });
    const put = (task, body) => fs.writeFileSync(path.join(root, 'port', 'timelog', `${task}.md`), `# Time log ${task}\n\n${body}\n`);
    const good = '- 2026-12-12 | K1 | 30 | 12 files | helper';
    const has = (r, m) => r.errors.some((e) => e.includes(m));
    const tryLine = (line) => { put('T9', line); return checkTask(root, 'T9'); };
    const bad = (line, m) => has(tryLine(line), m);
    const GOOD = '2026-12-12 | K1 | 30 | 12 files | helper';
    const goodOk = !tryLine('- ' + GOOD).errors.length;
    put('T8', '- ' + GOOD);
    const noTask = checkTask(root, 'T8');
    fs.rmSync(path.join(root, 'port', 'timelog', 'T8.md'));
    put('T9', '- ' + GOOD);
    fs.writeFileSync(path.join(root, 'port', 'timelog', 't7.md'), '# Time log T7\n- ' + GOOD + '\n');
    const stray = buildAggregate(root);
    fs.rmSync(path.join(root, 'port', 'timelog', 't7.md'));
    const report = (rows) => reportRules('<!-- rule-catalogue -->\n| ID | x |\n|---|---|\n' + rows);
    fs.writeFileSync(path.join(dir, 'extra.md'), '<!-- rule-catalogue -->\n| ID | x |\n|---|---|\n' + [...RULES, 'K10'].map((r) => `| ${r} | a |`).join('\n') + '\n');
    const rulesOut = (() => { const log = console.log; let o = ''; console.log = (m) => { o += m; }; try { return [cmdRules(['--from', path.join(dir, 'extra.md')]), o]; } finally { console.log = log; } })();
    fs.mkdirSync(path.join(root, 'port', 'tasks', 'T7-y'), { recursive: true });
    put('T7', '');
    const headerOnly = checkTask(root, 'T7');
    const list = [
      ['report has an extra rule id K10', rulesOut[0] === 1 && rulesOut[1].includes('RULES MISMATCH')],
      ['a log file with no session line', has(headerOnly, 'no session line')],
      ['unknown rule id K99', bad('- 2026-12-12 | K99 | 30 | 12 files | helper', 'is not a rule id')],
      ['catalogue row **V13**', report('| K1 | a |\n| **V13** | b |\n').some((x) => x.startsWith('BAD-ROW'))],
      ['no minutes field', bad('- 2026-12-12 | K1 | 12 files | helper', 'not "- <date>')],
      ['minutes 30min', bad('- 2026-12-12 | K1 | 30min | 12 files | helper', 'is not a whole number')],
      ['minutes 0', bad('- 2026-12-12 | K1 | 0 | 12 files | helper', 'is not a whole number')],
      ['list item with *', bad('* ' + GOOD, 'would be skipped')],
      ['indented list item', bad('  - ' + GOOD, 'would be skipped')],
      ['numbered list item', bad('1. ' + GOOD, 'would be skipped')],
      ['task T8 has no ledger folder', has(noTask, 'does not exist')],
      ['file t7.md in timelog folder', stray.errors.some((e) => e.includes('t7.md'))],
    ];
    const grp = (names) => list.filter(([n]) => names.includes(n));
    const all = (names) => grp(names).length === names.length && grp(names).every(([, ok]) => ok);
    for (const [n, ok] of list) console.log(`  ${ok ? 'caught' : 'MISSED'} ${n}`);
    const cases = [
      ['unknown rule ids (a task line, a catalogue row, a report with an extra id) are refused, and a good line passes', goodOk && all(['unknown rule id K99', 'catalogue row **V13**', 'report has an extra rule id K10'])],
      ['a line without minutes, with bad minutes, or written as a list item is refused', all(['no minutes field', 'minutes 30min', 'minutes 0', 'list item with *', 'indented list item', 'numbered list item'])],
      ['a task that does not exist, a mis-named log file, and a log with no session are refused', all(['task T8 has no ledger folder', 'file t7.md in timelog folder', 'a log file with no session line'])],
    ];
    let pass = 0;
    for (const [name, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (ok) pass++; }
    console.log(pass === 3 && cases.length === 3 ? 'CONTROL OK 3/3' : `CONTROL FAILED ${pass}/${cases.length}`);
    return pass === 3 && cases.length === 3 ? 0 : 1;
  } finally { rmDir(dir); }
}

const [cmd, ...rest] = process.argv.slice(2);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (cmd === '--control') process.exit(control());
  if (cmd === 'report') {
    const { cmdReport } = await import('./report.mjs');
    process.exit(cmdReport(rest, ROOT, path.resolve(ROOT, '..', '..', '..', 'reports', 'Codemod for 1.21 to 1.20.1 changes.md'), { RULES, checkTask, listTasks }));
  }
  const run = { rules: cmdRules, check: cmdCheck, aggregate: cmdAggregate }[cmd];
  if (!run) { console.log('usage: timelog.mjs rules --from <report> | check --task T<n> | aggregate [--check] | report --check <decision.md> [--plant] | report --print | report --control | --control'); process.exit(2); }
  process.exit(run(rest));
}
