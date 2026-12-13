// `timelog.mjs report`: compares the time-log figures in the codemod decision (T21) with what port/timelog/T*.md gives.
// Called through timelog.mjs:
//   node tools/port-helper/timelog/timelog.mjs report --check <decision.md> [--from <codemod report>]   prints REPORT MATCHES TIMELOG
//   node tools/port-helper/timelog/timelog.mjs report --check <decision.md> --plant                     temp copy with the uncovered minutes changed by one; prints PLANTED CAUGHT
//   node tools/port-helper/timelog/timelog.mjs report --print                                          prints the block for T21 to paste
//   node tools/port-helper/timelog/timelog.mjs report --control                                        planted faults (an off-by-one figure, a rule-verdict mix-up)
// FILE FORMAT (the decision file holds exactly one block, the lines in this order, written by T21 from `report --print`):
//   <!-- timelog-figures:begin -->
//   - minutes K1: <n>            one line per catalogue rule (report order, then V, L, X), then OTHER; whole minutes over every port/timelog/T*.md
//   - minutes OTHER: <n>
//   - minutes total: <n>
//   - helper-uncovered mechanical minutes: <n>
//   - helper-uncovered mechanical person-days: <n.nn>
//   - time-log trigger (uncovered above 1080 minutes): MET | NOT MET
//   <!-- timelog-figures:end -->
// Definitions (coordinator ruling R5-4, from the codemod report): mechanical = a log line whose rule has the verdict Blind or Review in the
// report's rule catalogue (read at check time); Manual and OTHER are not mechanical. Helper-uncovered = mechanical lines whose who is javac-led
// or hand. Person-day = 360 minutes (6 focused hours). The trigger is met only above 3 person-days (1080 minutes). The other trigger (five
// more committed NeoForge-source ports) is not in the log: it is coordinator input and is not checked here.
import fs from 'node:fs';
import path from 'node:path';
// RULES, checkTask and listTasks are passed in by timelog.mjs (a static import back would deadlock its top-level await)
let RULES, checkTask, listTasks;
import { tmpDir, rmDir } from '../../infra/lib.mjs';

export const PD_MINUTES = 360;
export const TRIGGER_MINUTES = 3 * PD_MINUTES;
export const BEGIN = '<!-- timelog-figures:begin -->';
export const END = '<!-- timelog-figures:end -->';
const norm = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

// id -> verdict (Blind | Review | Manual) from the catalogue table; null when the table is not plain
export function reportVerdicts(text) {
  const t = norm(text);
  const at = t.indexOf('<!-- rule-catalogue -->');
  if (at < 0) return { error: 'no <!-- rule-catalogue --> marker' };
  const map = new Map();
  let started = false;
  for (const line of t.slice(at).split('\n').slice(1)) {
    if (!line.startsWith('|')) { if (started) break; continue; }
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells[0] === 'ID' || /^:?-+:?$/.test(cells[0])) continue;
    started = true;
    const verdict = /^\**(Blind|Review|Manual)\**$/.exec(cells[5] || '')?.[1];
    if (!/^[A-Z]+\d+$/.test(cells[0]) || !verdict) return { error: `catalogue row "${cells[0]}" has no plain id or no Blind/Review/Manual verdict in column 6` };
    map.set(cells[0], verdict);
  }
  return { map };
}

export function figures(root, verdicts) {
  const per = new Map([...RULES, 'OTHER'].map((r) => [r, 0]));
  let uncovered = 0;
  const errors = [];
  for (const task of listTasks(root)) {
    if (task.startsWith('?')) { errors.push(`port/timelog/${task.slice(1)} is not named T<n>.md`); continue; }
    const { errors: e, entries } = checkTask(root, task);
    errors.push(...e.map((x) => `${task}: ${x}`));
    for (const en of entries) {
      per.set(en.id, per.get(en.id) + en.minutes);
      const v = verdicts.get(en.id);
      if ((v === 'Blind' || v === 'Review') && en.who !== 'helper') uncovered += en.minutes;
    }
  }
  const total = [...per.values()].reduce((a, b) => a + b, 0);
  const lines = [BEGIN];
  for (const [r, m] of per) lines.push(`- minutes ${r}: ${m}`);
  lines.push(`- minutes total: ${total}`, `- helper-uncovered mechanical minutes: ${uncovered}`,
    `- helper-uncovered mechanical person-days: ${(uncovered / PD_MINUTES).toFixed(2)}`,
    `- time-log trigger (uncovered above ${TRIGGER_MINUTES} minutes): ${uncovered > TRIGGER_MINUTES ? 'MET' : 'NOT MET'}`, END);
  return { lines, errors };
}

export function compare(decisionText, wanted) {
  const t = norm(decisionText).split('\n');
  const b = t.indexOf(BEGIN), e = t.indexOf(END);
  if (b < 0 || e < b || t.indexOf(BEGIN, b + 1) >= 0 || t.indexOf(END, e + 1) >= 0) return ['the decision file does not hold exactly one timelog-figures block'];
  const have = t.slice(b, e + 1).map((l) => l.replace(/\s+$/, ''));
  const diffs = [];
  for (let i = 0; i < Math.max(have.length, wanted.length); i++) if (have[i] !== wanted[i]) diffs.push(`line ${i + 1} of the block: has "${have[i] ?? '(missing)'}", the log gives "${wanted[i] ?? '(none)'}"`);
  return diffs;
}

function load(root, reportPath) {
  if (!fs.existsSync(reportPath)) return { error: 'the codemod report was not found' };
  const v = reportVerdicts(fs.readFileSync(reportPath, 'utf8'));
  if (v.error) return { error: v.error };
  const bad = [...v.map.keys()].filter((r) => !RULES.includes(r)).concat(RULES.filter((r) => !v.map.has(r)));
  if (bad.length) return { error: `catalogue and script rule ids differ: ${bad}` };
  return { verdicts: v.map };
}

export function cmdReport(args, root, defaultReport, deps) {
  if (deps) ({ RULES, checkTask, listTasks } = deps);
  const fi = args.indexOf('--from');
  const reportPath = path.resolve(fi >= 0 ? args[fi + 1] || '' : defaultReport);
  if (args.includes('--control')) return control();
  const pi = args.includes('--print');
  const ci = args.indexOf('--check');
  const file = ci >= 0 ? args[ci + 1] : null;
  if (!file && !pi) { console.log('usage: report --check <decision.md> [--plant] [--from <report>] | report --print | report --control'); return 2; }
  const l = load(root, reportPath);
  if (l.error) { console.log(`REPORT FAIL: ${l.error}`); return 1; }
  const f = figures(root, l.verdicts);
  if (f.errors.length) { for (const e of f.errors) console.log(`REPORT FAIL ${e}`); return 1; }
  if (pi) { console.log(f.lines.join('\n')); return 0; }
  const src = path.resolve(file);
  if (!fs.existsSync(src)) { console.log('REPORT FAIL: the decision file was not found'); return 1; }
  let text = fs.readFileSync(src, 'utf8');
  if (args.includes('--plant')) {
    const dir = tmpDir('timelog-plant');
    try {
      const copy = path.join(dir, 'decision.md');
      const planted = norm(text).replace(/^(- helper-uncovered mechanical minutes: )(\d+)$/m, (_, a, n) => `${a}${Number(n) + 1}`);
      fs.writeFileSync(copy, planted);
      if (planted === norm(text)) { console.log('PLANT FAILED: no uncovered-minutes line to change'); return 1; }
      const diffs = compare(fs.readFileSync(copy, 'utf8'), f.lines);
      console.log(diffs.length ? 'PLANTED CAUGHT' : 'PLANTED MISSED');
      return diffs.length ? 0 : 1;
    } finally { rmDir(dir); }
  }
  const diffs = compare(text, f.lines);
  if (diffs.length) { for (const d of diffs) console.log(`REPORT MISMATCH ${d}`); return 1; }
  console.log('REPORT MATCHES TIMELOG');
  return 0;
}

function control() {
  const dir = tmpDir('timelog-report-control');
  try {
    const root = path.join(dir, 'repo');
    fs.mkdirSync(path.join(root, 'port', 'tasks', 'T9-x'), { recursive: true });
    fs.mkdirSync(path.join(root, 'port', 'timelog'), { recursive: true });
    fs.writeFileSync(path.join(root, 'port', 'timelog', 'T9.md'), [
      '# Time log T9', '',
      '- 2026-12-12 | K1 | 100 | 5 | helper',          // Blind, helper: covered
      '- 2026-12-12 | K1 | 20 | 5 | hand',              // Blind, hand: uncovered
      '- 2026-12-12 | V3 | 30 | 5 | javac-led',         // Review, javac-led: uncovered
      '- 2026-12-12 | K6 | 400 | 1 | hand',             // Manual: not mechanical
      '- 2026-12-12 | OTHER (x) | 700 | 1 | hand', ''].join('\n'));
    const rows = RULES.map((r) => `| ${r} | p | t | pl | f | ${{ K1: 'Blind', V3: 'Review' }[r] || 'Manual'} | w |`);
    const rep = (mix) => ['<!-- rule-catalogue -->', '| ID | a | b | c | d | Verdict | Why |', '|---|---|---|---|---|---|---|', ...rows.map((r) => (mix && r.startsWith('| K6 ') ? r.replace('Manual', 'Blind') : r)), ''].join('\n');
    const repFile = path.join(dir, 'report.md'); fs.writeFileSync(repFile, rep(false));
    const mixFile = path.join(dir, 'mixed.md'); fs.writeFileSync(mixFile, rep(true));
    const good = figures(root, load(root, repFile).verdicts);
    const mixed = figures(root, load(root, mixFile).verdicts);
    const dec = path.join(dir, 'decision.md'); fs.writeFileSync(dec, `# Decision\n\n${good.lines.join('\n')}\n`);
    const run = (a) => { const out = []; const log = console.log; console.log = (s) => out.push(s); try { return [cmdReport(a, root, repFile), out.join('\n')]; } finally { console.log = log; } };
    const [c1, o1] = run(['--check', dec]);
    const [c2, o2] = run(['--check', dec, '--plant']);
    const mixDec = path.join(dir, 'decision-mixed.md'); fs.writeFileSync(mixDec, `${mixed.lines.join('\n')}\n`);
    const [c3] = run(['--check', mixDec]);
    const cases = [
      ['the right figures match (uncovered 50 = 20 + 30; Manual K6 and OTHER not counted)', c1 === 0 && o1 === 'REPORT MATCHES TIMELOG' && good.lines.includes('- helper-uncovered mechanical minutes: 50')],
      ['the uncovered minutes changed by one is caught (--plant)', c2 === 0 && o2 === 'PLANTED CAUGHT'],
      ['a rule-verdict mix-up (Manual read as Blind: uncovered 450) is caught', c3 === 1 && mixed.lines.includes('- helper-uncovered mechanical minutes: 450')],
    ];
    let pass = 0;
    for (const [n, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (ok) pass++; }
    console.log(pass === 3 ? 'CONTROL OK 3/3' : `CONTROL FAILED ${pass}/3`);
    return pass === 3 ? 0 : 1;
  } finally { rmDir(dir); }
}
