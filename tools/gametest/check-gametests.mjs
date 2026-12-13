// T6 check-gametests: the judge of T17-T19's GameTest runs. Reads the Gradle log of the GameTest server run and the @GameTest methods of the source.
//   node tools/gametest/check-gametests.mjs --task T<n> [--log <file>]                    -> GAMETESTS OK <n> passed 0 failed
//   node tools/gametest/check-gametests.mjs --task T<n> --coverage <port/tests/COVERAGE.md>   -> COVERAGE OK <n>/<n>
//   node tools/gametest/check-gametests.mjs --task T<n> --expect-planted                  -> PLANTED FAULT CAUGHT 2/2
//   node tools/gametest/check-gametests.mjs --task T19 --modpack-section <COVERAGE.md>     -> MODPACK SECTION OK <n>/<n>
//   node tools/gametest/check-gametests.mjs --control                                      -> CONTROL OK check-gametests 4/4
//
// The log is build/logs/<task>-runGameTestServer.log (written by tools/run-gradle.mjs; T19's modpack run: <task>-runModpackGameTestServer.log).
// Vanilla 1.20.1 reports a passed test nowhere, so the test source set must install a reporter (GlobalTestReporter.replaceWith) that prints, once
// per finished test, exactly one line  `GAMETEST-RESULT PASSED <methodName>`  or  `GAMETEST-RESULT FAILED <methodName>`  (the @GameTest method
// name; a "<class>." prefix is allowed). The summary line `All N required tests passed` (or `N required tests failed`) is also required.
// Tests that the planted-fault run adds carry `planted` in their method name; --expect-planted wants exactly two of them FAILED and nothing else failed.
// A passed run writes build/gametest-last-run.json ({ "passed": [...] }) for upstream-fixes.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reportControl, repoRoot, rmDir, tmpDir } from '../port-helper/compare/lib.mjs';

const TESTDIR = path.join(repoRoot, 'forge', 'src', 'test', 'java');
const NBT = 'bookcase clipboard clock cookie_jar dinner_plate disc_rack display_case fancy_armor_stand fancy_crafter fancy_sign label potion_shelf printing_table shelf sword_pedestal table tool_rack typewriter seat'.split(' ');
const COMPONENT = 'big_book_content written_big_book_content clipboard_content stockroom_catalog_content typewriter_page stored_position'.split(' ');
const HOPPER = 'bookcase cookie_jar dinner_plate disc_rack display_case fancy_armor_stand fancy_crafter label potion_shelf shelf sword_pedestal table tool_rack typewriter'.split(' ');
const SUFFIXES = { 'nbt_roundtrip_': NBT, 'component_roundtrip_': COMPONENT, 'hopper_insert_': HOPPER };

export function declaredTests(dir = TESTDIR) {
  const names = new Set();
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.java')) {
        const src = fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        for (const m of src.matchAll(/@GameTest\b(?:\s*\((?:[^()]|\([^()]*\))*\))?\s*(?:@\w+(?:\s*\((?:[^()]|\([^()]*\))*\))?\s*)*(?:public\s+|static\s+|private\s+|protected\s+)*void\s+([A-Za-z0-9_]+)\s*\(/g)) names.add(m[1]);
      }
    }
  };
  walk(dir);
  return names;
}

export function parseLog(log) {
  const results = new Map(); // name -> 'PASSED' | 'FAILED'
  for (const m of log.matchAll(/GAMETEST-RESULT (PASSED|FAILED) (?:[\w.]*\.)?([A-Za-z0-9_]+)/g)) {
    if (results.get(m[2]) === 'FAILED') continue;
    results.set(m[2], m[1]);
  }
  // vanilla failure lines: "<name> failed! <reason>"
  for (const m of log.matchAll(/^.*?\b(?:[\w.]*\.)?([A-Za-z0-9_]+) failed! /gm)) results.set(m[1].toLowerCase() === m[1] ? m[1] : m[1], 'FAILED');
  const ok = /All (\d+) required tests passed/.exec(log);
  const bad = /(\d+) required tests failed/.exec(log);
  return { results, passedCount: ok ? Number(ok[1]) : null, failedCount: bad ? Number(bad[1]) : null };
}

export function judge(log, declared) {
  const p = parseLog(log);
  const lines = [];
  const failed = [...p.results].filter(([, v]) => v === 'FAILED').map(([k]) => k);
  for (const f of failed) lines.push(`FAILED-TEST ${f}`);
  if (p.failedCount) lines.push(`SUMMARY ${p.failedCount} required tests failed`);
  if (p.passedCount === null && !p.failedCount) lines.push('NO-SUMMARY the log has no "All N required tests passed" line');
  if (!declared.size) lines.push('NO-TESTS no @GameTest method in forge/src/test/java');
  if (p.passedCount !== null && p.passedCount !== declared.size) lines.push(`COUNT ${p.passedCount} tests ran, ${declared.size} @GameTest methods declared`);
  const missing = [...declared].filter((d) => p.results.get(d) === undefined);
  if (missing.length) lines.push(`NOT-REPORTED ${missing.length} declared test(s) have no result line, e.g. ${missing.slice(0, 3).join(', ')}`);
  const passed = [...p.results].filter(([, v]) => v === 'PASSED').map(([k]) => k);
  return { lines, passed, failed, p };
}

export function coverageNames(text, { modpack = false } = {}) {
  const t = text.replace(/\r\n?/g, '\n');
  const i = t.indexOf('\n## 6.');
  const body = modpack ? t.slice(i) : (i < 0 ? t : t.slice(0, i));
  const names = [];
  for (const line of body.split('\n')) {
    if (!line.startsWith('- `')) continue;
    // the backticked names at the start of the bullet (up to the first colon)
    const head = /^- ((?:`[a-z0-9_*]+`(?:,\s*)?)+)/.exec(line);
    if (head) for (const m of head[1].matchAll(/`([a-z0-9_*]+)`/g)) names.push(m[1]);
  }
  return [...new Set(names)];
}

export function judgeCoverage(text, declared, passed, opts) {
  const lines = [];
  const names = coverageNames(text, opts);
  const pass = new Set(passed);
  let n = 0;
  for (const name of names) {
    const star = name.endsWith('*');
    const prefix = star ? name.slice(0, -1) : name;
    let required = star ? [...declared].filter((d) => d.startsWith(prefix)) : [name];
    if (star && SUFFIXES[prefix]) {
      const want = SUFFIXES[prefix].map((s) => prefix + s);
      for (const w of want) if (!declared.has(w)) lines.push(`COVERAGE-MISSING ${w}`);
      required = want;
    } else if (star && !required.length) lines.push(`COVERAGE-MISSING ${name} (no @GameTest method with that prefix)`);
    else if (!star && !declared.has(name)) lines.push(`COVERAGE-MISSING ${name}`);
    const notPassed = required.filter((r) => declared.has(r) && !pass.has(r));
    for (const r of notPassed) lines.push(`COVERAGE-NOT-PASSED ${r}`);
    if (!lines.some((l) => l.includes(` ${name}`) || (star && l.includes(` ${prefix}`)))) n++;
  }
  if (!names.length) lines.push('COVERAGE-EMPTY no names parsed from the coverage file');
  return { lines, n, total: names.length };
}

export function judgePlanted(log) {
  const p = parseLog(log);
  const planted = [...p.results].filter(([k]) => /planted/i.test(k));
  const lines = [];
  if (p.passedCount === null && !p.failedCount) lines.push('NO-SUMMARY the planted run has no summary line (a crashed run proves nothing)');
  const caught = planted.filter(([, v]) => v === 'FAILED');
  if (planted.length !== 2) lines.push(`PLANTED-COUNT ${planted.length} planted tests reported, 2 expected`);
  for (const [k, v] of planted) if (v !== 'FAILED') lines.push(`PLANTED-PASSED ${k} passed although its fault was planted`);
  for (const [k, v] of p.results) if (v === 'FAILED' && !/planted/i.test(k)) lines.push(`OTHER-FAILURE ${k}`);
  return { lines, caught: caught.length };
}

// the --coverage verdict: a run with any failure, missing test or failed summary fails before any name is checked
export function coverageLines(log, declared, coverageText) {
  const j = judge(log, declared);
  if (j.lines.length) return j.lines;
  return judgeCoverage(coverageText, declared, j.passed).lines;
}

export function coverageFailedCase() {
  const declared = new Set(['alpha', 'beta']);
  const cov = '## 1. x\n- `alpha`: a\n'; // the covered name passed; only the uncovered test failed
  const res = (a, b) => `GAMETEST-RESULT ${a} alpha\nGAMETEST-RESULT ${b} beta\n`;
  const good = coverageLines(`${res('PASSED', 'PASSED')}All 2 required tests passed :)\n`, declared, cov).length === 0;
  const bad = coverageLines(`${res('PASSED', 'FAILED')}1 required tests failed :(\n`, declared, cov).length > 0;
  return ['a coverage run over a failed log', good && bad];
}

const logFor = (task, kind = 'runGameTestServer') => path.join(repoRoot, 'build', 'logs', `${task}-${kind}.log`);

// ---- control ------------------------------------------------------------------------------------------------------------------
function controlCases() {
  const dir = tmpDir('t6-gt');
  try {
    fs.writeFileSync(path.join(dir, 'ATest.java'), 'class ATest {\n @GameTest(template = "x")\n public static void alpha(GameTestHelper h) {}\n @GameTest\n public void beta(GameTestHelper h) {}\n @GameTest(batch = "b", timeoutTicks = 100)\n void gamma(GameTestHelper h) {}\n}\n');
    const declared = declaredTests(dir);
    const res = (st) => `${[...st].map(([n, v]) => `GAMETEST-RESULT ${v} ${n}`).join('\n')}\n`;
    const good = res([['alpha', 'PASSED'], ['beta', 'PASSED'], ['gamma', 'PASSED']]) + 'All 3 required tests passed :)\n';
    const cov = '## 1. x\n- `alpha`: a\n- `beta`, `gamma`: b\n\n## 6. y\n- `xp_fluid_from_other_mod`: z\n';
    const failedLog = res([['alpha', 'PASSED'], ['beta', 'FAILED'], ['gamma', 'PASSED']]) + '1 required tests failed :(\n';
    const clean = judge(good, declared).lines.length === 0 && judge(failedLog, declared).lines.length > 0 && judgeCoverage(cov, declared, ['alpha', 'beta', 'gamma']).lines.length === 0;
    const oneFailed = judge(res([['alpha', 'PASSED'], ['beta', 'FAILED'], ['gamma', 'PASSED']]) + '1 required tests failed :(\n', declared).lines.length > 0;
    const fewer = judge(res([['alpha', 'PASSED'], ['beta', 'PASSED']]) + 'All 2 required tests passed :)\n', declared).lines.length > 0;
    const covMissing = judgeCoverage(`${cov.replace('## 6.', '- `delta`: q\n\n## 6.')}`, declared, ['alpha', 'beta', 'gamma']).lines.some((l) => l.startsWith('COVERAGE-MISSING delta'));
    const plantedLog = res([['planted_one', 'PASSED'], ['planted_two', 'PASSED'], ['alpha', 'PASSED']]);
    const plantedOk = judgePlanted(`${res([['planted_one', 'FAILED'], ['planted_two', 'FAILED'], ['alpha', 'PASSED']])}2 required tests failed :(\n`).lines.length === 0;
    const plantedPass = judgePlanted(plantedLog).lines.length > 0 && judgePlanted(res([['planted_one', 'FAILED'], ['planted_two', 'FAILED']])).lines.length > 0;
    return [['one failed test is refused (and the clean log is accepted)', clean && oneFailed], ['fewer tests run than declared is refused', fewer], ['a COVERAGE.md name with no test is refused', covMissing], ['a planted-fault run that passes is refused (and a failing one accepted)', plantedOk && plantedPass]];
  } finally { rmDir(dir); }
}

function main() {
  const argv = process.argv.slice(2);
  const val = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  if (argv.includes('--control')) return reportControl('check-gametests', controlCases());
  const task = val('task');
  if (!task) { console.log('usage: --task T<n> [--log f] [--coverage f | --expect-planted | --modpack-section f] | --control'); return 2; }
  const modpack = argv.includes('--modpack-section');
  const logPath = val('log') || logFor(task, modpack ? 'runModpackGameTestServer' : 'runGameTestServer');
  if (!fs.existsSync(logPath)) { console.log(`GAMETESTS FAILED no log at ${path.relative(repoRoot, logPath)}`); return 1; }
  const log = fs.readFileSync(logPath, 'utf8');
  const declared = declaredTests();
  const emit = (lines, ok) => { for (const l of lines.slice(0, 30)) console.log(l); if (!ok) console.log(`FAILED ${lines.length} finding(s)`); return ok ? 0 : 1; };
  if (argv.includes('--expect-planted')) {
    const r = judgePlanted(log);
    if (r.lines.length === 0) { console.log('PLANTED FAULT CAUGHT 2/2'); return 0; }
    return emit(r.lines, false);
  }
  if (modpack) {
    const p = parseLog(log);
    const r = judgeCoverage(fs.readFileSync(path.resolve(repoRoot, val('modpack-section')), 'utf8'), new Set(p.results.keys()), [...p.results].filter(([, v]) => v === 'PASSED').map(([k]) => k), { modpack: true });
    if (r.lines.length === 0) { console.log(`MODPACK SECTION OK ${r.n}/${r.total}`); return 0; }
    return emit(r.lines, false);
  }
  const j = judge(log, declared);
  if (val('coverage')) {
    const covText = fs.readFileSync(path.resolve(repoRoot, val('coverage')), 'utf8');
    const lines = coverageLines(log, declared, covText); // one path for the gate and for the control: a failed run fails before any name is checked
    if (lines.length === 0) { const r = judgeCoverage(covText, declared, j.passed); console.log(`COVERAGE OK ${r.n}/${r.total}`); return 0; }
    return emit(lines, false);
  }
  const lastRun = path.join(repoRoot, 'build', 'gametest-last-run.json');
  fs.mkdirSync(path.join(repoRoot, 'build'), { recursive: true });
  if (j.lines.length) fs.rmSync(lastRun, { force: true }); // a failed run leaves no last passed run behind
  else fs.writeFileSync(lastRun, `${JSON.stringify({ passed: j.passed.sort() }, null, 2)}\n`);
  if (j.lines.length === 0) { console.log(`GAMETESTS OK ${j.passed.length} passed 0 failed`); return 0; }
  return emit(j.lines, false);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
