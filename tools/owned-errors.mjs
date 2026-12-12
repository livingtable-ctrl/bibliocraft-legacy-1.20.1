// G12: counts javac errors only inside the given OWNS globs.
//   node tools/owned-errors.mjs --log <javac or gradle log> (--owns "<glob>,<glob>" | --owns-from <GATES.md>) [--max N]
//   node tools/owned-errors.mjs --task T<n> (--owns-from <GATES.md> | --baseline <file>)   log = build/logs/T<n>-compileJava.log
//   node tools/owned-errors.mjs --control
// The log must show that javac really ran (`> Task :forge:compileJava` executed, not skipped or up to date); otherwise the
// count is UNKNOWN and the command fails, so a skipped compile never reads as `OWNED ERRORS 0`.
// A porting task passes its compile gate when this count is 0 for its own files; foreign errors are listed as a number.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function globToRegex(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function ownsFromLedger(text) {
  const m = /^OWNS:\s*(.+)$/m.exec(text);
  if (!m) throw new Error('no OWNS line');
  return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}

// Normalises a javac path to a repo-relative forward-slash path (from the first forge/ or src/ segment).
export function relPath(p) {
  let s = p.replace(/\\/g, '/');
  const r = root.replace(/\\/g, '/');
  if (s.toLowerCase().startsWith(r.toLowerCase() + '/')) return s.slice(r.length + 1);
  const i = s.search(/(^|\/)(forge|common|tools|port)\//);
  return i >= 0 ? s.slice(s[i] === '/' ? i + 1 : i) : s;
}

// true when the Gradle log shows :compileJava executed (a failure with javac errors counts)
export function compileRan(log) {
  return /^> Task :(?:forge:)?compileJava(?: FAILED)?\s*$/m.test(log);
}

export function count(log, globs) {
  const res = globs.map(globToRegex);
  let owned = 0;
  let foreign = 0;
  const files = new Map();
  for (const line of log.split(/\r?\n/)) {
    const m = /^(?:\[\w+\]\s*)?(.+?\.java):(\d+):\s*error:/.exec(line);
    if (!m) continue;
    const rel = relPath(m[1]);
    if (res.some((r) => r.test(rel))) { owned++; files.set(rel, (files.get(rel) || 0) + 1); } else foreign++;
  }
  return { owned, foreign, files };
}

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

if (argv.includes('--control')) {
  const log = [
    '> Task :forge:compileJava FAILED',
    `${root}/forge/src/main/java/com/example/mine/Owned.java:10: error: cannot find symbol`,
    '        foo();',
    `${root}/forge/src/main/java/com/example/other/Foreign.java:7: error: package net.neoforged.neoforge does not exist`,
    'Note: some input files use unchecked operations.',
    '2 errors',
  ].join('\n');
  const globs = ['forge/src/main/java/com/example/mine/**'];
  const r = count(log, globs);
  const results = [['the planted owned error is reported', r.owned === 1], ['the planted foreign error is ignored', r.foreign === 1 && !r.files.has('forge/src/main/java/com/example/other/Foreign.java')]];
  let pass = 0;
  for (const [n, ok] of results) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (ok) pass++; }
  const guard = !compileRan('> Task :forge:compileJava UP-TO-DATE\nBUILD SUCCESSFUL') && !compileRan('') && compileRan(log);
  console.log(`${guard ? 'ok  ' : 'FAIL'} (extra guard, not counted) a log in which javac never ran is refused as UNKNOWN`);
  if (!guard) process.exit(1);
  console.log(pass === 2 ? 'CONTROL OK owned-errors 2/2' : `CONTROL FAILED owned-errors ${pass}/2`);
  process.exit(pass === 2 ? 0 : 1);
} else {
  const task = arg('--task');
  const logFile = arg('--log') || (task ? path.join(root, 'build', 'logs', `${task}-compileJava.log`) : null);
  const baseline = arg('--baseline');
  const owns = arg('--owns') ? arg('--owns').split(',').map((x) => x.trim()) : arg('--owns-from') ? ownsFromLedger(fs.readFileSync(arg('--owns-from'), 'utf8')) : null;
  if (!logFile || (!owns && !baseline)) { console.error('usage: node tools/owned-errors.mjs (--log <file> | --task T<n>) (--owns "<globs>" | --owns-from <GATES.md> | --baseline <file>)'); process.exit(2); }
  if (!fs.existsSync(logFile)) { console.log(`OWNED ERRORS UNKNOWN: log not found: ${path.relative(root, logFile)}`); process.exit(3); }
  const log = fs.readFileSync(logFile, 'utf8');
  if (!compileRan(log)) { console.log('OWNED ERRORS UNKNOWN: the log does not show :forge:compileJava executing (compile skipped, up to date, or failed before javac)'); process.exit(3); }
  if (baseline) {
    const { owned, files } = count(log, ['**']);
    const lines = [...files].sort(([a], [b]) => a.localeCompare(b)).map(([f, n]) => `${n}\t${f}`);
    fs.mkdirSync(path.dirname(path.resolve(baseline)), { recursive: true });
    fs.writeFileSync(baseline, lines.join('\n') + '\n');
    console.log(`BASELINE RECORDED ${owned} errors in ${files.size} files`);
    process.exit(0);
  }
  const { owned, foreign, files } = count(log, owns);
  for (const [f, n] of files) console.log(`${n}\t${f}`);
  console.log(`OWNED ERRORS ${owned} (foreign errors ignored: ${foreign})`);
  const max = arg('--max');
  process.exit(owned > Number(max || 0) ? 1 : 0);
}
