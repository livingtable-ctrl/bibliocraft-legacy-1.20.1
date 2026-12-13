// CI scope (task "CI scope", owner decision 2026-12-13 "Scan ported files only"): CI judges only the files of FINISHED porting tasks, and gets
// stricter as the port grows. forge/src still holds unported 1.21 code until the porting tasks T8-T17 are merged.
//   node tools/infra/ci-scope.mjs status           print what is judged; write full=true|false to $GITHUB_OUTPUT (the workflow's `if:` on the strict steps reads it)
//   node tools/infra/ci-scope.mjs lint <silent-override|residue>   run that lint once per merged task with --owns-from its ledger
//   node tools/infra/ci-scope.mjs compile          scoped compile: the four compile tasks with javac errors tolerated, then tools/owned-errors.mjs per merged task
//   node tools/infra/ci-scope.mjs --control        planted faults (every shape below is a marked `// cond:` line; tools/infra/mutation-sweep.mjs removes them one at a time)
//   --root <dir> replaces the repository root (the control uses it).
// A task is MERGED when port/notes/T<n>/review.md exists, or was ever added in HEAD's history (a later delete or move of the note does not un-merge it).
// The judged list is JUDGED (T8-T17: their OWNS globs split forge/src exactly). T7 (OWNS forge/src/**, a whole-tree sweep) and T22 (OWNS forge/src/main/java/**,
// its tests sit under T17's folder) are NOT judged by design. CI is STRICT (strict `./gradlew :forge:build` and the GameTests required, no code change) once every
// task of FULL_AFTER has merged: T8-T17 and the integration task T18, so the strict build is proven on T18's own branch before it merges ("until T18", brief).
// ACCEPTED BY DESIGN (Info, R23: crafted input in an internal tool; re-read whenever this file changes):
//  - the env: of the ci-scope steps is not restricted (SWEEP_ORIGIN_DIR re-roots the tool, GITHUB_OUTPUT redirects status): every value that is not a crafted decoy tree fails closed;
//  - the merged signal is a file in the tree: a wrongly committed review.md turns CI strict or judged early (fails closed: red, never green);
//  - the compile step sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED and BIBLIOCRAFT_CI_SCOPED_COMPILE only in the Gradle child's environment; forge/build.gradle lets
//    that pair through on GitHub Actions only for exactly the four compile task names. A person who edits both this file and build.gradle can weaken it: it guards mistakes.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { git, reportControl, rmDir, tmpDir } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// under the mutation sweep this file runs from a temp copy; SWEEP_ORIGIN_DIR is the real tools/infra folder
const REAL_ROOT = path.resolve(process.env.SWEEP_ORIGIN_DIR || HERE, '..', '..');
export const JUDGED = ['T8', 'T9', 'T10', 'T11', 'T12', 'T13', 'T14', 'T15', 'T16', 'T17'];
export const FULL_AFTER = [...JUDGED, 'T18'];
export const COMPILE_TASKS = [':forge:compileApiJava', ':forge:compileJava', ':forge:compileDataJava', ':forge:compileTestJava'];
export const LINTS = ['silent-override', 'residue'];
const NO_MATCH_GLOB = 'port/ci-scope/NO-MERGED-TASK-OWNS-NOTHING';

const rel = (root, p) => path.relative(root, p).split(path.sep).join('/');
const reviewPath = (t) => `port/notes/${t}/review.md`;

// merged = the note exists, or HEAD's history ever added it
export function isMerged(root, t) {
  if (fs.existsSync(path.join(root, reviewPath(t)))) return true;
  // a shallow clone cannot see a review.md that was added and later moved: refuse it (the workflow checks out with fetch-depth: 0); a git failure is an error, never "not merged"
  if (git(['rev-parse', '--is-shallow-repository'], { cwd: root }).trim() === 'true') throw new Error('shallow clone: the history that proves a task merged is missing (check out with fetch-depth: 0)'); // cond:shallow
  return git(['log', '-1', '--full-history', '--diff-filter=A', '--format=%H', 'HEAD', '--', reviewPath(t)], { cwd: root }).trim() !== ''; // cond:history
}

// the ledger of a task: exactly one port/tasks/T<n>-*/GATES.md with an OWNS: line; throws otherwise (fail closed)
export function ledgerOf(root, t) {
  const dir = path.join(root, 'port', 'tasks');
  const hits = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((d) => d.startsWith(`${t}-`) && fs.existsSync(path.join(dir, d, 'GATES.md')));
  if (hits.length !== 1) throw new Error(`${t}: expected exactly one port/tasks/${t}-*/GATES.md, found ${hits.length}`); // cond:ledger-unique
  const file = path.join(dir, hits[0], 'GATES.md');
  if (!/^OWNS:\s*\S/m.test(fs.readFileSync(file, 'utf8'))) throw new Error(`${t}: no OWNS: line in ${rel(root, file)}`);
  return file;
}

export function scope(root) {
  const merged = JUDGED.filter((t) => isMerged(root, t));
  const mergedAll = FULL_AFTER.filter((t) => isMerged(root, t));
  return { merged, pending: JUDGED.filter((t) => !merged.includes(t)), full: mergedAll.length === FULL_AFTER.length };
}

const globRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + (g.endsWith('/') ? '.*' : '') + '$');
function javaFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) javaFiles(p, out); else if (e.name.endsWith('.java')) out.push(p); }
  return out;
}
// Java files under forge/src that no judged task's OWNS line covers (today 0: the ten ledgers split the tree exactly)
function unownedCount(root) {
  const res = [];
  for (const t of JUDGED) {
    try { res.push(...fs.readFileSync(ledgerOf(root, t), 'utf8').match(/^OWNS:\s*(.+)$/m)[1].split(',').map((s) => globRe(s.trim()))); } catch { /* a missing ledger only matters for a merged task */ }
  }
  return javaFiles(path.join(root, 'forge', 'src')).filter((f) => !res.some((r) => r.test(rel(root, f)))).length;
}

export function statusText(root) {
  const s = scope(root);
  const lines = [
    `CI SCOPE: ${s.merged.length} of ${JUDGED.length} porting tasks merged${s.merged.length ? ` (${s.merged.join(', ')})` : ''}; pending: ${s.pending.length ? s.pending.join(', ') : 'none'}`,
    'CI SCOPE: T7 (whole-tree sweep) and T22 (covered by the owners above) are not judged by design',
    `CI SCOPE: ${unownedCount(root)} Java files under forge/src belong to none of the ${JUDGED.length} judged tasks`,
    s.full ? `CI SCOPE: STRICT: every task of ${FULL_AFTER[0]}..${FULL_AFTER[FULL_AFTER.length - 1]} has merged, so the strict Build and the GameTests are required` : `CI SCOPE: SCOPED: the strict Build and the GameTests are skipped by design until ${FULL_AFTER[0]}..${FULL_AFTER[FULL_AFTER.length - 1]} have all merged`,
  ];
  return { s, lines };
}

function cmdStatus(root, env) {
  const { s, lines } = statusText(root);
  for (const l of lines) console.log(l);
  const out = env.GITHUB_OUTPUT;
  if (env.GITHUB_ACTIONS === 'true' && !out) { console.log('CI SCOPE FAILED: GITHUB_OUTPUT is not set on GitHub Actions, so the strict steps could not be switched on'); return 1; } // cond:output-required
  if (out) {
    try { fs.appendFileSync(out, `full=${s.full ? 'true' : 'false'}\n`); } catch (e) { console.log(`CI SCOPE FAILED: cannot write GITHUB_OUTPUT (${e.code || e.message})`); return 1; }
  }
  return 0;
}

function cmdLint(root, name, lintRoot) {
  if (!LINTS.includes(name)) { console.error(`usage: ci-scope.mjs lint <${LINTS.join('|')}>`); return 2; }
  const { merged, pending, full } = scope(root);
  if (full) { // once every task has merged the whole tree is judged, like the bare lint before this task: a file nobody owns is linted too
    const r = spawnSync(process.execPath, [path.join(REAL_ROOT, 'tools', 'port-helper', 'lint', `${name}.mjs`), ...(lintRoot ? ['--root', root] : [])], { encoding: 'utf8', cwd: root, maxBuffer: 1 << 28 });
    console.log(`${name}: STRICT, every porting task has merged: the whole forge/src tree is judged, exit ${r.status}`);
    const text = `${r.stdout || ''}${r.stderr || ''}`.trim();
    if (text) console.log(text.split('\n').map((l) => `  ${l}`).join('\n'));
    return r.status === 0 ? 0 : 1; // cond:lint-full
  }
  if (!merged.length) { console.log(`0 of ${JUDGED.length} porting tasks merged: nothing judged by ${name} (pending: ${JUDGED[0]}..${JUDGED[JUDGED.length - 1]})`); return 0; }
  let bad = 0;
  for (const t of merged) {
    const ledger = ledgerOf(root, t);
    const args = [path.join(REAL_ROOT, 'tools', 'port-helper', 'lint', `${name}.mjs`), '--owns-from', ledger, ...(lintRoot ? ['--root', root] : [])];
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: root, maxBuffer: 1 << 28 });
    const text = `${r.stdout || ''}${r.stderr || ''}`.trim();
    console.log(`${name} ${t}: exit ${r.status}`);
    if (text) console.log(text.split('\n').map((l) => `  ${l}`).join('\n'));
    if (r.status !== 0) bad++; // cond:lint-exit
  }
  console.log(`${name}: judged ${merged.length} merged tasks (${merged.join(', ')}); ${pending.length} pending not judged; ${bad} failed`);
  return bad ? 1 : 0;
}

// javac errors of the four compile tasks, judged against the merged tasks' ledgers; returns { problems, lines }
export function judgeCompile(root, merged, logText, gradleStatus) {
  const problems = [];
  const lines = [];
  if (gradleStatus !== 0) problems.push(`Gradle exited with ${gradleStatus} (the compile errors are tolerated, so any failure is a real one: a dependency, toolchain or configuration problem)`); // cond:gradle-exit
  // Gradle labels a tolerated-errors compile that executed and wrote no classes UP-TO-DATE (measured: its diagnostics and `N errors` line come right before that label), and forge/build.gradle
  // forces every compile task to run (upToDateWhen false) under the tolerated-errors env, so UP-TO-DATE is not a skip here; absent, NO-SOURCE, SKIPPED and FROM-CACHE are.
  for (const t of COMPILE_TASKS) {
    if (!new RegExp(`^> Task ${t}(?: FAILED| UP-TO-DATE)?\\s*$`, 'm').test(logText)) problems.push(`${t} did not run in the log (absent, skipped, from cache or no source): its errors would read as none`); // cond:four-tasks
  }
  const logFile = path.join(root, 'build', 'logs', 'compileJava.log');
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.writeFileSync(logFile, logText);
  const runOwned = (extra, label) => {
    const r = spawnSync(process.execPath, [path.join(REAL_ROOT, 'tools', 'owned-errors.mjs'), '--log', logFile, ...extra], { encoding: 'utf8', cwd: root });
    const text = `${r.stdout || ''}${r.stderr || ''}`.trim();
    lines.push(`${label}: exit ${r.status}`, ...text.split('\n').map((l) => `  ${l}`));
    if (r.status !== 0) problems.push(`${label}: owned-errors exit ${r.status}`); // cond:owned-exit
  };
  if (!merged.length) runOwned(['--owns', NO_MATCH_GLOB], `0 of ${JUDGED.length} porting tasks merged: log trust check only, no errors judged`);
  for (const t of merged) runOwned(['--owns-from', ledgerOf(root, t)], `compile ${t}`);
  return { problems, lines };
}

function cmdCompile(root) {
  const { merged, full } = scope(root);
  if (full) { console.log('CI SCOPE FAILED: every porting task has merged: the strict Build step must run, not the scoped compile'); return 1; } // cond:compile-full
  const gradlew = path.join(root, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
  // stdout and stderr go to one file, in the order Gradle wrote them (no shell pipe); a Windows path with a space needs quotes under shell: true
  fs.mkdirSync(path.join(root, 'build', 'logs'), { recursive: true });
  const rawFile = path.join(root, 'build', 'logs', 'compileJava.raw.log');
  const fd = fs.openSync(rawFile, 'w');
  const r = spawnSync(process.platform === 'win32' ? `"${gradlew}"` : gradlew, ['--no-daemon', ...COMPILE_TASKS], { cwd: root, stdio: ['ignore', fd, fd], shell: process.platform === 'win32', env: { ...process.env, BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: '1', BIBLIOCRAFT_CI_SCOPED_COMPILE: '1' } });
  fs.closeSync(fd);
  const logText = fs.readFileSync(rawFile, 'utf8');
  const { problems, lines } = judgeCompile(root, merged, logText, r.status === null ? 1 : r.status);
  console.log(`CI SCOPE compile: ${merged.length} of ${JUDGED.length} porting tasks merged${merged.length ? ` (${merged.join(', ')})` : ''}; log: build/logs/compileJava.log`);
  for (const l of lines) console.log(l);
  if (problems.length) { console.log('CI SCOPE COMPILE FAILED\n' + problems.join('\n')); return 1; }
  console.log('CI SCOPE COMPILE OK');
  return 0;
}

function control() {
  const base = tmpDir('ci-scope');
  const SELF = fileURLToPath(import.meta.url);
  const cases = [];
  const commit = (root, msg) => {
    git(['-c', 'core.autocrlf=false', 'add', '-A'], { cwd: root });
    git(['-c', 'user.name=ci-scope', '-c', 'user.email=ci-scope@example.invalid', 'commit', '-q', '-m', msg, '--allow-empty'], { cwd: root });
  };
  try {
    const mk = (name, { merged = [], tasks = JUDGED, owns = {}, files = {} } = {}) => {
      const root = path.join(base, name);
      fs.mkdirSync(root, { recursive: true });
      git(['-c', 'init.defaultBranch=main', 'init', '-q'], { cwd: root });
      for (const t of tasks) {
        const d = path.join(root, 'port', 'tasks', `${t}-x`);
        fs.mkdirSync(d, { recursive: true });
        fs.writeFileSync(path.join(d, 'GATES.md'), `# Gates\n\nOWNS: ${owns[t] || `forge/src/main/java/x/${t.toLowerCase()}/**`}, port/notes/${t}/**\n`);
      }
      for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); }
      for (const t of merged) { fs.mkdirSync(path.join(root, 'port', 'notes', t), { recursive: true }); fs.writeFileSync(path.join(root, reviewPath(t)), 'x\n'); }
      commit(root, 'seed');
      return root;
    };
    const run = (root, args, env = {}) => {
      const e = { ...process.env, ...env };
      for (const k of Object.keys(env)) if (env[k] === null) delete e[k];
      const r = spawnSync(process.execPath, [SELF, '--root', root, ...args], { encoding: 'utf8', env: e });
      return { status: r.status, text: `${r.stdout || ''}${r.stderr || ''}` };
    };
    const dirty = 'package x;\nimport net.neoforged.neoforge.client.model.generators.ModelFile;\nclass A {}\n';
    const clean = 'package x;\nclass B {}\n';
    const err = (f) => `${f}:10: error: cannot find symbol`;
    const okTasks = COMPILE_TASKS.map((t) => `> Task ${t}`);
    const logOf = (errors, tasks = okTasks) => [...tasks, ...errors, ...(errors.length ? [`${errors.length} error${errors.length > 1 ? 's' : ''}`] : []), 'BUILD SUCCESSFUL'].join('\n');
    const compileRoot = mk('compile', { merged: ['T8'], owns: { T8: 'forge/src/main/java/x/own/**' } });
    const j = (logText, status = 0, merged = ['T8']) => judgeCompile(compileRoot, merged, logText, status);
    const OWN = 'forge/src/main/java/x/own/A.java';
    const FOREIGN = 'forge/src/main/java/x/other/B.java';

    // zero merged
    const zero = mk('zero');
    const zs = run(zero, ['status'], { GITHUB_ACTIONS: null, GITHUB_OUTPUT: null });
    cases.push(['with 0 tasks merged, status prints "0 of 10 porting tasks merged" and SCOPED, and lint prints that nothing was judged and exits 0 (never a silent pass)', zs.status === 0 && zs.text.includes('0 of 10 porting tasks merged') && zs.text.includes('SCOPED') && LINTS.every((n) => { const r = run(zero, ['lint', n]); return r.status === 0 && r.text.includes('0 of 10 porting tasks merged: nothing judged'); })]);
    const zeroLog = judgeCompile(compileRoot, [], logOf([]), 0);
    const zeroBad = judgeCompile(compileRoot, [], '> Task :forge:compileJava UP-TO-DATE\nBUILD SUCCESSFUL', 0);
    cases.push(['with 0 tasks merged the compile step still checks that the log can be trusted: a clean log passes, a log where compile did not run fails', zeroLog.problems.length === 0 && zeroLog.lines.join('\n').includes('log trust check only') && zeroBad.problems.length > 0]);
    // compile judging
    cases.push(['an error in an owned file fails the compile step', j(logOf([err(OWN)])).problems.length > 0]);
    cases.push(['an error in a file no merged task owns is ignored', j(logOf([err(FOREIGN)])).problems.length === 0]);
    cases.push(['a compile task that did not run (compileDataJava NO-SOURCE, SKIPPED, FROM-CACHE or absent) fails: its errors would read as none, while UP-TO-DATE (what Gradle prints for a tolerated-errors compile that ran) passes', j(logOf([], okTasks.map((l) => (l.endsWith('compileDataJava') ? `${l} UP-TO-DATE` : l)))).problems.length === 0 && j(logOf([], okTasks.filter((l) => !l.endsWith('compileTestJava')))).problems.some((p) => p.includes('compileTestJava')) && ['NO-SOURCE', 'SKIPPED', 'FROM-CACHE'].every((w) => j(logOf([], okTasks.map((l) => (l.endsWith('compileDataJava') ? `${l} ${w}` : l)))).problems.some((p) => p.includes('compileDataJava')))]);
    cases.push(['a non-zero Gradle exit fails even when no error is owned', j(logOf([]), 1).problems.some((p) => p.includes('Gradle exited'))]);
    cases.push(['a javac summary that disagrees with the parsed errors (an unreadable error line) fails as UNKNOWN', j(logOf([err(FOREIGN)]).replace('1 error', '3 errors')).problems.length > 0]);
    const many = (n, fmt) => logOf(Array.from({ length: n }, (_, i) => `forge/src/main/java/x/other/F${i}.java:1: error: cannot find symbol`)).replace(`${n} errors`, `${fmt} errors`);
    cases.push(['a javac count with a thousands separator (1,200 errors) is read as 1200: the foreign errors are ignored, and the same log with a count that disagrees still fails', j(many(1200, '1,200')).problems.length === 0 && j(many(1200, '1,300')).problems.length > 0]);
    // lint
    const lintRoot = mk('lint', { merged: ['T8', 'T9'], owns: { T8: 'forge/src/main/java/x/own/**', T9: 'forge/src/main/java/x/other/**' }, files: { 'forge/src/main/java/x/own/A.java': dirty, 'forge/src/main/java/x/other/B.java': clean } });
    const lr = run(lintRoot, ['lint', 'residue']);
    cases.push(['the residue lint runs on every merged task without stopping at the first failure: the dirty owner fails (exit 1), the clean owner still runs, and only owned files are judged', lr.status === 1 && lr.text.includes('residue T8: exit 1') && lr.text.includes('residue T9: exit 0') && lr.text.includes('judged 2 merged tasks')]);
    const cleanRoot = mk('lintclean', { merged: ['T9'], owns: { T9: 'forge/src/main/java/x/other/**' }, files: { 'forge/src/main/java/x/own/A.java': dirty, 'forge/src/main/java/x/other/B.java': clean } });
    cases.push(['a dirty file that no merged task owns is not judged (exit 0), for both lints', LINTS.every((n) => run(cleanRoot, ['lint', n]).status === 0)]);
    const nomatch = mk('nomatch', { merged: ['T8'], owns: { T8: 'forge/src/main/java/x/nowhere/**' }, files: { 'forge/src/main/java/x/other/B.java': clean } });
    cases.push(['a merged task whose OWNS matches no Java file makes the lint exit 2, which fails the step (never a pass)', LINTS.every((n) => run(nomatch, ['lint', n]).status === 1)]);
    cases.push(['a lint name that is not one of the two is a usage error (exit 2)', run(zero, ['lint', 'other']).status === 2]);
    // strict: the whole tree is linted, including a file no task owns
    const strictLint = mk('strictlint', { merged: FULL_AFTER, tasks: FULL_AFTER, files: { 'forge/src/main/java/x/newpkg/N.java': dirty } });
    cases.push(['once every task has merged, the lints judge the whole tree: a dirty file that no task owns fails the residue lint (exit 1), and a clean tree passes both', run(strictLint, ['lint', 'residue']).status === 1 && LINTS.every((n) => run(mk(`strictclean-${n}`, { merged: FULL_AFTER, tasks: FULL_AFTER, files: { 'forge/src/main/java/x/newpkg/N.java': clean } }), ['lint', n]).status === 0)]);
    const hist = mk('hist', { merged: ['T8'] });
    fs.rmSync(path.join(hist, reviewPath('T8')));
    commit(hist, 'move the note');
    // shallow clone: a note that was added and then moved is invisible, so the step must fail, not read the task as unmerged
    const shallow = path.join(base, 'shallow');
    git(['clone', '-q', '--depth', '1', pathToFileURL(hist).href, shallow], { cwd: base });
    const sh = run(shallow, ['status']);
    cases.push(['in a shallow clone (depth 1) of a repository where a review.md was added and later moved, status fails (exit 1) instead of reading the task as unmerged, and the full clone counts it', sh.status === 1 && sh.text.includes('shallow clone') && run(hist, ['status']).text.includes('1 of 10 porting tasks merged (T8)')]);
    // a merge whose resolution drops the note: git's default history simplification follows only the parent that never had it
    const mg = mk('mergedrop', { merged: [] });
    git(['branch', 'side'], { cwd: mg });
    fs.mkdirSync(path.join(mg, 'port', 'notes', 'T8'), { recursive: true });
    fs.writeFileSync(path.join(mg, reviewPath('T8')), 'x\n');
    commit(mg, 'add the note');
    git(['checkout', '-q', 'side'], { cwd: mg });
    commit(mg, 'side work');
    git(['checkout', '-q', 'main'], { cwd: mg });
    git(['-c', 'user.name=ci-scope', '-c', 'user.email=ci-scope@example.invalid', 'merge', '-q', '--no-commit', '--no-ff', 'side'], { cwd: mg });
    fs.rmSync(path.join(mg, reviewPath('T8')));
    commit(mg, 'merge, dropping the note');
    // merged signal
    cases.push(['a task whose review.md was added once and later deleted (by a plain commit, or by a merge resolution that matches the parent without the note) still counts as merged; one never added does not', isMerged(hist, 'T8') && !isMerged(hist, 'T9') && isMerged(mg, 'T8')]);
    // strict
    const fullRoot = mk('full', { merged: FULL_AFTER, tasks: FULL_AFTER });
    const out = path.join(base, 'github-output');
    const fs1 = run(fullRoot, ['status'], { GITHUB_ACTIONS: 'true', GITHUB_OUTPUT: out });
    const fs0 = run(mk('partial', { merged: JUDGED, tasks: FULL_AFTER }), ['status'], { GITHUB_ACTIONS: 'true', GITHUB_OUTPUT: out });
    const wrote = fs.readFileSync(out, 'utf8');
    cases.push(['status writes full=true only when every task of T8..T18 has merged (T8..T17 alone writes full=false)', fs1.status === 0 && fs0.status === 0 && wrote === 'full=true\nfull=false\n' && fs1.text.includes('STRICT')]);
    const cf = run(fullRoot, ['compile']);
    cases.push(['the scoped compile refuses to run once every task has merged (a missing or misread output can never skip the strict build)', cf.status === 1 && cf.text.includes('the strict Build step must run')]);
    cases.push(['on GitHub Actions a missing GITHUB_OUTPUT fails status, and an unwritable one too', run(zero, ['status'], { GITHUB_ACTIONS: 'true', GITHUB_OUTPUT: null }).status === 1 && run(zero, ['status'], { GITHUB_ACTIONS: 'true', GITHUB_OUTPUT: path.join(base, 'no-such-dir', 'x') }).status === 1]);
    // ledgers
    const two = mk('two', { merged: ['T8'], files: { 'forge/src/main/java/x/t8/B.java': clean } });
    fs.cpSync(path.join(two, 'port', 'tasks', 'T8-x'), path.join(two, 'port', 'tasks', 'T8-y'), { recursive: true });
    const none = mk('none', { merged: ['T8'], tasks: ['T9'] });
    cases.push(['a merged task whose ledger resolves to two folders, or to none, fails the step', run(two, ['lint', 'residue']).status !== 0 && run(none, ['lint', 'residue']).status !== 0 && run(two, ['status']).status === 0]);
  } finally { rmDir(base); }
  return reportControl('ci-scope', cases, cases.length);
}

const argv = process.argv.slice(2);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ri = argv.indexOf('--root');
  const root = ri >= 0 ? path.resolve(argv[ri + 1]) : REAL_ROOT;
  const rest = ri >= 0 ? argv.filter((_, i) => i !== ri && i !== ri + 1) : argv;
  let code;
  try {
    if (rest.includes('--control')) code = control();
    else if (rest[0] === 'status') code = cmdStatus(root, process.env);
    else if (rest[0] === 'lint') code = cmdLint(root, rest[1], ri >= 0);
    else if (rest[0] === 'compile') code = cmdCompile(root);
    else { console.error('usage: node tools/infra/ci-scope.mjs status | lint <silent-override|residue> | compile | --control'); code = 2; }
  } catch (e) { console.log(`CI SCOPE FAILED: ${e.message}`); code = 1; }
  process.exit(code);
}
