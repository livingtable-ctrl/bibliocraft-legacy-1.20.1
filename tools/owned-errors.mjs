// G12: counts javac errors only inside the given OWNS globs.
//   node tools/owned-errors.mjs --log <javac or gradle log> (--owns "<glob>,<glob>" | --owns-from <GATES.md>) [--max N]
//   node tools/owned-errors.mjs --task T<n> (--owns-from <GATES.md> | --baseline <file>)   log = build/logs/T<n>-compileJava.log
//   node tools/owned-errors.mjs --control
// The log must show that javac really ran (`> Task :forge:compileJava` executed, not skipped or up to date); otherwise the
// count is UNKNOWN and the command fails, so a skipped compile never reads as `OWNED ERRORS 0`.
// The parsed error count must equal javac's own `N errors` line and the list must not be truncated (`only showing the first N
// errors`); otherwise the count is UNKNOWN too, so an error this parser cannot read never reads as `OWNED ERRORS 0`. --max must be a
// whole number.
// A porting task passes its compile gate when this count is 0 for its own files; foreign errors are listed as a number.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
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

// why the log cannot be trusted, or null: javac's summary line must match what was parsed and the error list must be complete
export function untrusted(log) {
  if (/only showing the first \d+ errors?/.test(log)) return 'javac truncated its error list (only showing the first N errors); raise -Xmaxerrs';
  const { owned, foreign } = count(log, ['**']);
  // one log can hold several compile tasks (api, main, data, test), each with its own `N errors` line: they are added up
  // javac writes a count of 1000 or more with the locale's thousands separator ("1,680 errors"): read it as 1680
  const sums = [...log.matchAll(/^(\d{1,3}(?:,\d{3})+|\d+) errors?\s*$/gm)].map((m) => Number(m[1].replace(/,/g, '')));
  const total = sums.reduce((a, b) => a + b, 0);
  const parsed = owned + foreign;
  if (sums.length && total !== parsed) return `javac reports ${total} errors (${sums.join(' + ')}) but ${parsed} were parsed`;
  if (!sums.length && /^> Task :(?:forge:)?compileJava FAILED\s*$/m.test(log)) return 'compileJava FAILED but the log has no javac error summary (a dependency, toolchain or compiler failure before any source was compiled)';
  if (/An exception has occurred in the compiler/.test(log)) return 'javac crashed (An exception has occurred in the compiler)';
  if (!sums.length && parsed > 0) return `${parsed} errors were parsed but the log has no javac summary line`;
  return null;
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
  // the checks run through the real command line on canned log files
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owned-errors-'));
  const cli = (text, ...extra) => {
    const lf = path.join(dir, `log-${fs.readdirSync(dir).length}.log`);
    fs.writeFileSync(lf, text);
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--log', lf, '--owns', globs.join(','), ...extra], { encoding: 'utf8' });
    return { status: r.status, text: (r.stdout || '') + (r.stderr || '') };
  };
  let results;
  try {
    const run = cli(log);
    // two compile tasks in one log (compileApiJava 1 error, compileJava 2 errors): counted against the sum of their summaries
    const two = cli(['> Task :forge:compileApiJava FAILED', `${root}/forge/src/main/java/com/example/mine/Api.java:3: error: cannot find symbol`, '1 error', '> Task :forge:compileJava FAILED', `${root}/forge/src/main/java/com/example/mine/Owned.java:10: error: cannot find symbol`, `${root}/forge/src/main/java/com/example/other/Foreign.java:7: error: package does not exist`, '2 errors'].join('\n'));
    const untrustedCases = [
      cli('> Task :forge:compileJava UP-TO-DATE\nBUILD SUCCESSFUL'),
      cli(''),
      cli('> Task :forge:compileJava FAILED\nerror: release version 17 not supported\n1 error'),
      cli(log.replace('2 errors', '5 errors')),
      cli(log.replace('2 errors', '100 errors\nonly showing the first 100 errors, of 300 total; use -Xmaxerrs if you would like to see more')),
      cli(log, '--max', 'abc'),
      cli('> Task :forge:compileJava FAILED\nExecution failed for task \':forge:compileJava\'.\n> Could not resolve all files for configuration \':forge:compileClasspath\'.'),
      cli('> Task :forge:compileJava FAILED\nAn exception has occurred in the compiler (17.0.1). Please file a bug\njava.lang.NullPointerException'),
      cli('> Task :forge:compileJava\nAn exception has occurred in the compiler (17.0.1). Please file a bug'),
      cli('> Task :forge:compileJava\nBUILD SUCCESSFUL', '--max', 'abc'),
    ];
    // a count of 1000 or more is printed with a thousands separator: 1,001 parsed errors (one owned) against "1,001 errors" must report the owned error, not read as UNKNOWN
    const big = [log.split('\n')[0], ...Array.from({ length: 1000 }, (_, i) => `${root}/forge/src/main/java/com/example/other/F${i}.java:1: error: cannot find symbol`), `${root}/forge/src/main/java/com/example/mine/Owned.java:10: error: cannot find symbol`, '1,001 errors'].join('\n');
    const thousands = cli(big);
    const expectedStatus = [3, 3, 3, 3, 3, 2, 3, 3, 3, 2];
    results = [
      ['the planted owned error is reported (exit 1, 1 owned), and in a two-task log (compileApiJava 1 error + compileJava 2 errors) the owned errors of both tasks are counted against the sum of their summaries', run.status === 1 && run.text.includes('OWNED ERRORS 1 (foreign errors ignored: 1)') && two.status === 1 && two.text.includes('OWNED ERRORS 2 (foreign errors ignored: 1)')],
      ['a javac count with a thousands separator ("1,001 errors") is read as 1001: the owned error among 1001 is reported (exit 1, 1 owned, 1000 foreign) instead of UNKNOWN', thousands.status === 1 && thousands.text.includes('OWNED ERRORS 1 (foreign errors ignored: 1000)')],
      ['the planted foreign error is ignored', run.text.includes('forge/src/main/java/com/example/mine/Owned.java') && !run.text.includes('Foreign.java')],
      ['a log it cannot trust is refused: compile skipped, an empty log, an error line javac counts but the parser cannot read, a summary that disagrees, a truncated list, a compileJava that FAILED with no javac summary (dependency or toolchain failure), a javac crash (exit 3 each), and a non-numeric --max (exit 2)', untrustedCases.every((c, i) => c.status === expectedStatus[i] && !c.text.includes('OWNED ERRORS 0'))],
    ];
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  let pass = 0;
  for (const [n, ok] of results) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (ok) pass++; }
  console.log(pass === 4 ? 'CONTROL OK owned-errors 4/4' : `CONTROL FAILED owned-errors ${pass}/4`);
  process.exit(pass === 4 ? 0 : 1);
} else {
  const task = arg('--task');
  const logFile = arg('--log') || (task ? path.join(root, 'build', 'logs', `${task}-compileJava.log`) : null);
  const baseline = arg('--baseline');
  const owns = arg('--owns') ? arg('--owns').split(',').map((x) => x.trim()) : arg('--owns-from') ? ownsFromLedger(fs.readFileSync(arg('--owns-from'), 'utf8')) : null;
  if (!logFile || (!owns && !baseline)) { console.error('usage: node tools/owned-errors.mjs (--log <file> | --task T<n>) (--owns "<globs>" | --owns-from <GATES.md> | --baseline <file>)'); process.exit(2); }
  if (!fs.existsSync(logFile)) { console.log(`OWNED ERRORS UNKNOWN: log not found: ${path.relative(root, logFile)}`); process.exit(3); }
  const maxArg = arg('--max');
  if (maxArg !== null && !/^\d+$/.test(maxArg)) { console.error('--max must be a whole number'); process.exit(2); }
  const log = fs.readFileSync(logFile, 'utf8');
  if (!compileRan(log)) { console.log('OWNED ERRORS UNKNOWN: the log does not show :forge:compileJava executing (compile skipped, up to date, or failed before javac)'); process.exit(3); }
  const why = untrusted(log);
  if (why) { console.log(`OWNED ERRORS UNKNOWN: ${why}`); process.exit(3); }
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
  process.exit(owned > Number(maxArg || 0) ? 1 : 0);
}
