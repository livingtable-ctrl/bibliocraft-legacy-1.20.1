// G15: the CI workflow builds with a literal Java 17 on every push (a bare push: trigger, no filter), runs runGameTestServer and checks its result
// afterwards under if: always() && steps.scope.outputs.full == 'true' (the strict steps are skipped by design until T8-T18 have merged), and runs the Node checks (silent-override lint, residue scan, path scan), in every job and every matching step, none
// of them switched off or allowed to fail; a piped GameTest run needs pipefail before the pipe.
// This is NOT a YAML parser: it accepts a canonical subset and refuses every other line (fail closed), so a layout a real YAML parser would read
// differently cannot hide a switched-off job or step. The workflow text is first reduced to printable ASCII plus LF (CRLF is normalised); outside
// block scalars (run: |) every line is a whole-line comment, \`key:\` or \`key: value\` or \`- value\` with even indentation and exactly one space after
// the dash, and a value never starts with ! & * ? " ' { [ % @ or a backtick, nor a dash followed by a space, nor a lone dash (except the on: list). Every refusal is one line marked \`// cond:<name>\`;
// --control plants each of them and tools/infra/mutation-sweep.mjs removes them one at a time (each mutant must make the control fail).
// Every required step (build, GameTests, result check, the three Node-check steps, the ci-scope status/lint/compile steps) is also refused if its command lines have a `||` anywhere, end in
// `exit 0` (with or without `;` or a comment) or a lone `exit`, or turn errexit off (`set +e`, `set +ex`, `set +o errexit`), and any pipe in them needs pipefail.
// It guards against MISTAKES, not deliberate evasion (R23). ACCEPTED BY DESIGN (Info; re-read whenever this checker changes):
//  - YAML tags and anchors after an extra-space dash (`-   !!str if: false`, `-   &a ...`): crafted input (the extra space is refused anyway);
//  - a decoy copy of the steps inside a block-scalar body, and Java 17 present only inside a scalar;
//  - key case and duplicate keys (`If:`, `Continue-On-Error:`, a duplicate `run:`, `on:`, `push:`, `jobs:` or job id): GitHub most likely rejects these loudly;
//  - `run: echo tools/infra/scan-paths.mjs` counted as the path scan, and `set +o pipefail` after `shell: bash`: both need deliberate disabling;
//  - a required-step fallback that needs deliberate crafting (`||` split over a line continuation, `exit 0` hidden in an alias or a sourced script,
//    `if ! ./gradlew ...; then` or `./gradlew ... && echo built` (bash -e does not exit inside an && list) around the command, Gradle --dry-run or -m, a required command replaced by `true # ...` or kept only inside an echo:
//    this applies to all six required steps);
//  - the compile-errors switch under a lowercase env key, a build.gradle guard hidden in a /* */ comment or a dead block, and how compileErrorsExpected is defined
//    (the check reads the guard's text only; whether Gradle refuses is proven at T18);
//  - two text-only narrowings against the committed checker: a `# java-version: 21` comment and `run: echo java-version: 21` pass; neither changes the Java used.
// CI SCOPE (task "CI scope", owner decision 2026-12-13): CI judges only the files of finished porting tasks (tools/infra/ci-scope.mjs). Every new shape is a marked
// condition with a planted fault: cond:scope-one/scope-run/scope-off/scope-order (the `id: scope` step runs ci-scope.mjs status, plain, once per job, before every step
// that reads it), cond:if-form (Build and GameTests carry exactly `if: steps.scope.outputs.full == 'true'`, the scoped compile exactly `!= 'true'`), cond:result-always (now
// exactly `always() && steps.scope.outputs.full == 'true'`), cond:no-compile and cond:compile-job (a scoped compile step exists, in every job with a strict build),
// cond:one-role (a step plays one role; a step's role is read from its run: lines only, never from its name:), cond:scope-exact (the scope, lint and compile steps are exactly their one command),
// cond:fetch-depth (the checkout needs fetch-depth: 0: the merged signal and the history scan read the whole history), cond:marker-env (BIBLIOCRAFT_CI_SCOPED_COMPILE is refused in the workflow text like BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED) and cond:guard-* (the build.gradle guard, below).
// Judged by ci-scope.mjs: T8-T17 (a task is merged once its review.md exists or was ever added in HEAD's history; a later delete does not un-merge it, planted case in its control).
// NOT judged by design: T7 (OWNS forge/src/**, a whole-tree sweep, would judge everything the moment it merged) and T22 (OWNS forge/src/main/java/**, covered by the owners
// above, its tests sit under T17). CI is strict once T8-T18 have all merged (ruling R5-20, option A: the strict build is proven on T18's own branch).
// WHAT NOW PASSES THAT WAS REFUSED BEFORE (each is needed by the design; everything else refused before is refused still):
//  1. `if: steps.scope.outputs.full == 'true'` on the strict Build and GameTests steps, and `if: always() && steps.scope.outputs.full == 'true'` on the result check
//     (before, only `always()` on them; the old forms are now refused on those steps): the strict steps are skipped by design while the tree is half ported, and required again
//     with no code change once ci-scope.mjs sees T8-T18 merged;
//  2. `node tools/infra/ci-scope.mjs lint silent-override|residue` as the lint steps (the bare scripts are still accepted): the lints judge only merged tasks' owned files;
//  3. forge/build.gradle: BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED on GitHub Actions no longer always throws. It passes only with BIBLIOCRAFT_CI_SCOPED_COMPILE=1 AND a command line
//     whose task names are exactly the four compile tasks (compileApiJava, compileJava, compileDataJava, compileTestJava), never :forge:build; the marker alone throws. This
//     narrows T1 ruling R13-n: the scoped compile (ci-scope.mjs compile, which sets both envs only in its own Gradle child) needs the errors tolerated so that every compile
//     task runs while the unported files still fail. ACCEPTED BY DESIGN (Info, R23): a person who edits the guard text and the task list together can weaken it.
//  4. a step whose role words (:forge:build, runGameTestServer, a lint or check script) appear only in its name:, env: or with:, not in its run: lines, is no longer a required step, so its
//     own if:/continue-on-error/shell lines go unjudged (round-2 High: the old reading let a step NAMED "Retry :forge:build" take a role it did not have). It runs nothing required.
import fs from 'node:fs';
import path from 'node:path';
import { read, repoRoot, reportControl } from './lib.mjs';

const indentOf = (l) => l.match(/^\s*/)[0].length;
const isComment = (l) => /^\s*#/.test(l);
const stripComments = (text) => text.split('\n').filter((l) => !isComment(l));
const BLOCK_START = /^\s*(?:-\s+)?[A-Za-z_][\w-]*:\s*[|>][+-]?\s*$/;
const SUBSET = 'a workflow line outside the accepted subset is refused';
const LINE_KEY = /^((?: {2})*)(- (?=\S))?([A-Za-z_][\w-]*):(?: (.+))?$/;
const LINE_ITEM = /^((?: {2})*)- (\S.*)$/;
const ON_LIST = /^on: *(?:push|\[ *[\w-]+(?: *, *[\w-]+)* *\])$/;

function subsetProblems(text) {
  const out = [];
  const lines = text.split('\n');
  const bad = /[^\x20-\x7E\n]/.exec(text);
  if (bad) out.push(`${SUBSET} (a character other than printable ASCII and LF: U+${bad[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`); // cond:ascii
  let block = -1; // key column of the line that opened a block scalar
  const jobsAt = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  const firstJob = jobsAt >= 0 ? lines.slice(jobsAt + 1).find((l) => l.trim() && !isComment(l)) : null;
  const jobInd = firstJob ? indentOf(firstJob) : -1;
  let inJobs = false;
  lines.forEach((l, n) => {
    const where = `line ${n + 1}: ${JSON.stringify(l.slice(0, 40))}`;
    const skip = !l.trim() || isComment(l) || (block >= 0 && indentOf(l) > block);
    if (block >= 0 && !skip) block = -1;
    if (skip) return;
    const m = LINE_KEY.exec(l);
    const item = m ? null : LINE_ITEM.exec(l);
    const val = m ? m[4] : item ? item[2] : null;
    const ok = !!(m || item);
    if (!ok) out.push(`${SUBSET} (not a whole-line comment, a plain key or a list item, or the indentation is odd) ${where}`); // cond:form
    if (indentOf(l) === 0) inJobs = /^jobs:\s*$/.test(l);
    const body = (val || '').replace(/\$\{\{[^}]*\}\}/g, 'X');
    const onList = ON_LIST.test(l.replace(/\$\{\{[^}]*\}\}/g, 'X'));
    if (ok && val && /^(?:[!&*?"'{[%@`]|-(?: |$))/.test(val) && !onList) out.push(`${SUBSET} (a value starts with one of ! & * ? " ' { [ % @ - or a backtick) ${where}`); // cond:valuestart
    if (ok && /(^|\s)#/.test(body)) out.push(`${SUBSET} (trailing comment) ${where}`); // cond:comment
    if (ok && !onList && /[{}[\]]/.test(body)) out.push(`${SUBSET} (flow value) ${where}`); // cond:flow
    if (m && m[3] === 'on' && !m[1] && val && !onList) out.push(`${SUBSET} (an inline on: must be push or a list holding plain names) ${where}`); // cond:on-inline
    if (inJobs && jobInd > 0 && indentOf(l) === jobInd && !(m && !m[2] && val === undefined)) out.push(`${SUBSET} (a line at job level that is not a plain job header) ${where}`); // cond:jobheader
    if (m && val && /^[|>][+-]?$/.test(val)) block = m[1].length + (m[2] ? 2 : 0);
  });
  return out;
}

// the steps of one job, backslash continuations joined: [{ code, ind }]
function stepsOf(lines) {
  const at = lines.findIndex((l) => /^\s*steps:\s*$/.test(l));
  const rest = at < 0 ? [] : lines.slice(at + 1);
  const first = rest.find((l) => /^\s*-\s/.test(l));
  const ind = first ? indentOf(first) : 0;
  const body = [];
  for (const l of rest) { if (l.trim() && indentOf(l) < ind) break; body.push(l); }
  const steps = [];
  for (const l of body) { if (indentOf(l) === ind && /^\s*-\s/.test(l)) steps.push([l]); else if (steps.length) steps[steps.length - 1].push(l); }
  return steps.map((ls) => ({ code: ls.join('\n').replace(/\\\n\s*/g, ' '), ind }));
}

// every job of the workflow: its own direct keys (if, continue-on-error) and its steps; a job needs a plain steps: (or uses:)
function jobsOf(text) {
  const lines = stripComments(text);
  const at = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  const body = [];
  if (at >= 0) for (const l of lines.slice(at + 1)) { if (l.trim() && indentOf(l) === 0) break; body.push(l); }
  const first = body.find((l) => l.trim());
  const ind = first ? indentOf(first) : 0;
  const jobs = [];
  for (const l of body) { if (l.trim() && indentOf(l) === ind && /^\s*[A-Za-z_][\w-]*:\s*$/.test(l)) jobs.push([l]); else if (jobs.length) jobs[jobs.length - 1].push(l); }
  return jobs.map((ls) => {
    const childInd = indentOf(ls.slice(1).find((l) => l.trim()) || '');
    const direct = ls.slice(1).filter((l) => l.trim() && indentOf(l) === childInd);
    return { name: ls[0].trim().replace(/:$/, ''), direct, steps: stepsOf(ls), hasSteps: direct.some((l) => /^\s*steps:\s*$/.test(l) || /^\s*uses:\s*\S/.test(l)) };
  });
}

// the push trigger must be a bare push: key of the on: block itself (or in an inline list), with no branch, path or tag filter ("every push")
function pushProblems(text) {
  const out = [];
  const lines = stripComments(text);
  const at = lines.findIndex((l) => /^on:/.test(l));
  if (at < 0) out.push('the workflow has no on: block'); // cond:on-missing
  const inline = at >= 0 ? lines[at].replace(/^on:\s*/, '') : '';
  if (inline && !/\bpush\b/.test(inline)) out.push('the workflow does not run on every push (the inline on: has no push)'); // cond:push-inline
  const block = [];
  if (at >= 0 && !inline) for (const l of lines.slice(at + 1)) { if (l.trim() && indentOf(l) === 0) break; block.push(l); }
  const childInd = indentOf(block.find((l) => l.trim()) || '');
  const pi = block.findIndex((l) => indentOf(l) === childInd && /^\s+push:/.test(l));
  if (at >= 0 && !inline && pi < 0) out.push('the workflow does not run on push (no push: key in the on: block)'); // cond:push-missing
  if (pi >= 0 && block[pi].replace(/^\s+push:\s*/, '')) out.push('the push trigger has a value (it must be a bare push: that runs on every push)'); // cond:push-value
  const tail = pi >= 0 ? block.slice(pi + 1) : [];
  const end = tail.findIndex((l) => l.trim() && indentOf(l) <= childInd);
  const filtered = (end < 0 ? tail : tail.slice(0, end)).some((l) => /^\s*(?:branches|branches-ignore|paths|paths-ignore|tags|tags-ignore):/.test(l));
  if (filtered) out.push('the push trigger has a filter (it must run on every push)'); // cond:push-filter
  return out;
}

// the exact `if:` a step may carry, by what it runs (CI scope: the strict steps need the scope step's full output, the scoped compile its complement)
const FULL_T = "steps.scope.outputs.full == 'true'";
const FULL_NOT = "steps.scope.outputs.full != 'true'";
const COMPILE_STEP = /ci-scope\.mjs\s+compile\b/;
const STATUS_STEP = /ci-scope\.mjs\s+status\b/;
function allowedIf(code) {
  if (/check-gametest-result\.mjs/.test(code)) return [`always() && ${FULL_T}`];
  if (/runGameTestServer|:forge:build/.test(code)) return [FULL_T];
  if (COMPILE_STEP.test(code)) return [FULL_NOT];
  if (STATUS_STEP.test(code)) return [];
  return ['always()'];
}
const MUST_CARRY = (code) => /check-gametest-result\.mjs|runGameTestServer|:forge:build/.test(code) || COMPILE_STEP.test(code);

// allow-list for a job or a required step: no `if:` except exactly one of allowedIf (a step only), continue-on-error absent or exactly false
function switchedOff(lines, allowed) {
  const out = [];
  for (const l of lines) {
    const m = /^\s*(?:-\s+)?(if|continue-on-error):\s*(.*?)\s*$/.exec(l);
    if (m && m[1] === 'if' && !allowed.includes(m[2])) out.push(`if: ${m[2]}`);
    if (m && m[1] === 'continue-on-error' && m[2] !== 'false') out.push(`continue-on-error: ${m[2]}`);
  }
  return out;
}

// the command lines of a step: ONLY its run: key (the key line itself when inline, and the block scalar's lines), never its name:, env:, with: or other keys. A step's role
// (strict build, GameTests, a Node check, the scoped compile) is read from these lines alone, so a name such as "Silent-override lint (before :forge:build)" cannot give it another role.
function runLines(step) {
  const lines = step.code.split('\n');
  // the run: key only at the step's own key indent: an env: or with: entry named run: (deeper) is never read as the command
  const at = lines.findIndex((l) => (indentOf(l) === step.ind + 2 && /^\s*run:/.test(l)) || (indentOf(l) === step.ind && /^\s*-\s+run:/.test(l)));
  if (at < 0) return [];
  const keyInd = indentOf(lines[at]) + (/^\s*-\s+run:/.test(lines[at]) ? 2 : 0);
  const out = [lines[at]];
  for (const l of lines.slice(at + 1)) { if (l.trim() && indentOf(l) <= keyInd) break; out.push(l); }
  return out.filter((l) => !BLOCK_START.test(l));
}
const cmdOf = (step) => runLines(step).join('\n');

// does this step pipe (a single |, not ||, not the block-scalar indicator) without pipefail set before the pipe? `shell: bash` counts only at the step's own key indent
function pipeWithoutPipefail(step) {
  const lines = step.code.split('\n');
  const keyInd = step.ind + 2;
  const shell = lines.some((l) => indentOf(l) === keyInd && /^\s*shell:\s*bash\s*$/.test(l));
  const run = lines.filter((l) => !BLOCK_START.test(l) && !/^\s*(?:-\s+)?(name|shell|if|continue-on-error|uses|with):/.test(l));
  const pipeAt = run.findIndex((l) => /(?<!\|)\|(?!\|)/.test(l));
  const setAt = run.findIndex((l) => /^\s*(?:run:\s*)?set\s+-[a-z]*o\s+pipefail/.test(l));
  return pipeAt >= 0 && !shell && !(setAt >= 0 && setAt <= pipeAt);
}

// forge/build.gradle must refuse the compile-errors switch on GitHub Actions (an env built from an expression, $GITHUB_ENV or a self-hosted runner could set it where a scan of the workflow text cannot see)
// CI scope: the one exception is the scoped compile of tools/infra/ci-scope.mjs, allowed only with the marker env AND a command line naming exactly the four compile tasks
const SCOPED_TASKS = [':forge:compileApiJava', ':forge:compileJava', ':forge:compileDataJava', ':forge:compileTestJava'];
export function guardProblems(gradleText) {
  const p = [];
  const lines = gradleText.replace(/\r\n?/g, '\n').split('\n').filter((l) => !/^\s*\/\//.test(l));
  const throws = (re) => { const i = lines.findIndex((l) => re.test(l)); return i >= 0 && /throw new GradleException\(/.test(lines[i + 1] || ''); };
  if (!throws(/^\s*if\s*\(\s*compileErrorsExpected\s*&&\s*System\.getenv\('GITHUB_ACTIONS'\)\s*==\s*'true'\s*&&\s*!ciScopedCompile\s*\)\s*\{\s*$/)) p.push('forge/build.gradle does not throw when GITHUB_ACTIONS is true and BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED is set (outside the scoped compile)'); // cond:guard-present
  if (!throws(/^\s*if\s*\(\s*ciScopedMarker\s*&&\s*!compileErrorsExpected\s*\)\s*\{\s*$/)) p.push('forge/build.gradle does not throw when BIBLIOCRAFT_CI_SCOPED_COMPILE is set without BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED'); // cond:guard-marker-alone
  if (!lines.some((l) => /^\s*def\s+ciScopedMarker\s*=\s*System\.getenv\('BIBLIOCRAFT_CI_SCOPED_COMPILE'\)\s*==\s*'1'\s*$/.test(l))) p.push('forge/build.gradle does not read BIBLIOCRAFT_CI_SCOPED_COMPILE == 1 as the scoped-compile marker'); // cond:guard-marker
  const tl = lines.find((l) => /^\s*def\s+ciScopedTasks\s*=/.test(l)) || '';
  const items = ((/\[([^\]]*)\]/.exec(tl) || [])[1] || '').split(',').map((s) => s.trim());
  const named = items.map((s) => /^'([^']*)'$/.exec(s)?.[1]);
  if (!/^\s*def\s+ciScopedTasks\s*=\s*\[[^\]]*\]\s+as\s+Set\s*$/.test(tl) || named.length !== SCOPED_TASKS.length || SCOPED_TASKS.some((x) => !named.includes(x))) p.push('forge/build.gradle ciScopedTasks is not exactly the four compile tasks'); // cond:guard-tasks
  if (!lines.some((l) => /^\s*def\s+ciScopedCompile\s*=\s*ciScopedMarker\s*&&\s*\(gradle\.startParameter\.taskNames\s+as\s+Set\)\s*==\s*ciScopedTasks\s*$/.test(l))) p.push('forge/build.gradle ciScopedCompile does not compare the command-line task names with ciScopedTasks'); // cond:guard-names
  // the scoped compile accepts the label UP-TO-DATE only because every compile task is forced to run under the tolerated-errors env: that line must stay
  const eb = lines.findIndex((l) => /^\s*if\s*\(\s*compileErrorsExpected\s*\)\s*\{\s*$/.test(l));
  const ebBody = eb < 0 ? [] : lines.slice(eb + 1, eb + 1 + Math.max(0, lines.slice(eb + 1).findIndex((l) => /^\s*\}\s*$/.test(l))));
  if (!ebBody.some((l) => /^\s*outputs\.upToDateWhen\s*\{\s*false\s*\}/.test(l))) p.push('forge/build.gradle no longer forces the compile tasks to run (outputs.upToDateWhen { false } inside the if (compileErrorsExpected) block) under the tolerated-errors env'); // cond:guard-uptodate
  return p;
}

export function validate(raw) {
  const text = raw.replace(/\r\n?/g, '\n'); // a Windows checkout has CRLF
  const p = subsetProblems(text);
  p.push(...pushProblems(text));
  const code = stripComments(text).join('\n');
  if (/BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED/.test(code)) p.push('the workflow sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED (javac errors would not fail the build in CI)'); // cond:compile-errors-env
  if (/BIBLIOCRAFT_CI_SCOPED_COMPILE/.test(code)) p.push('the workflow sets BIBLIOCRAFT_CI_SCOPED_COMPILE (only tools/infra/ci-scope.mjs sets it, in its own Gradle child)'); // cond:marker-env
  const javas = [...code.matchAll(/^\s*(?:-\s+)?java-version:\s*(.*?)\s*$/gm)].map((m) => m[1]);
  if (!javas.length) p.push('no setup-java java-version'); // cond:java-none
  const setups = [];
  for (const j of jobsOf(text)) setups.push(...j.steps.filter((st) => /^\s*(?:-\s+)?uses:\s*actions\/setup-java\b/m.test(st.code)));
  for (const st of setups) if (!/^\s*java-version:\s*17\s*$/m.test(st.code)) p.push('every setup-java step needs its own literal `java-version: 17`'); // cond:java-setup
  for (const j of jobsOf(text)) for (const st of j.steps) if (/^\s*(?:-\s+)?uses:\s*actions\/checkout\b/m.test(st.code) && !/^\s*fetch-depth:\s*0\s*$/m.test(st.code)) p.push('a checkout step needs fetch-depth: 0 (ci-scope.mjs and scan-paths --history read the whole history; a shallow clone would un-merge tasks)'); // cond:fetch-depth
  if (/java-version-file/.test(code)) p.push('java-version-file is refused (the Java version must be the literal java-version: 17)'); // cond:java-file
  for (const v of javas) if (v !== '17') p.push(`java-version ${v} is not the literal 17`); // cond:java-not17
  const jobs = jobsOf(text);
  if (!jobs.length) p.push('the workflow has no job'); // cond:no-job
  for (const j of jobs) if (!j.hasSteps) p.push(`job ${j.name} has no plain steps: or uses:`); // cond:job-nosteps
  for (const j of jobs) if (switchedOff(j.direct, []).length) p.push(`job ${j.name} is switched off or allowed to fail (${switchedOff(j.direct, []).join(', ')})`); // cond:job-off
  const all = jobs.flatMap((j) => j.steps.map((s, i) => ({ ...s, job: j, i })));
  const matching = (re) => all.filter((s) => re.test(cmdOf(s)));
  const gts = matching(/runGameTestServer/);
  if (!gts.length) p.push('no runGameTestServer step'); // cond:no-gametest
  // a piped GameTest run must fail on Gradle's own exit code (pipefail), not the pipe's last command: `shell: bash` at the step's key indent (adds -eo pipefail)
  // or set -o pipefail before the pipe, judged on EVERY step that runs it (not another step, not a comment)
  for (const st of gts) if (pipeWithoutPipefail(st)) p.push('the piped GameTest run has no pipefail (use `shell: bash` in that step)'); // cond:pipefail
  // every required step: no shell trick that makes it exit 0 whatever happens, and a pipe in it needs pipefail like the GameTest step
  // CI scope: a job that runs a strict or scoped step needs exactly one `id: scope` step, running ci-scope.mjs status with no if and no continue-on-error, before every step that reads steps.scope
  for (const j of jobs) {
    const idx = j.steps.map((s, i) => ({ ...s, i }));
    const users = idx.filter((s) => /steps\.scope\b/.test(s.code) || MUST_CARRY(cmdOf(s)));
    const scopes = idx.filter((s) => /^\s*(?:-\s+)?id:\s*scope\s*$/m.test(s.code));
    if (users.length && scopes.length !== 1) p.push(`job ${j.name} has ${scopes.length} steps with id: scope (it needs exactly one before its strict and scoped steps)`); // cond:scope-one
    const sc = scopes[0];
    if (sc && !(runLines(sc).length === 1 && /^\s*(?:run:\s*)?node tools\/infra\/ci-scope\.mjs status\s*$/.test(runLines(sc)[0]))) p.push(`the scope step of job ${j.name} is not exactly node tools/infra/ci-scope.mjs status`); // cond:scope-run
    if (sc && switchedOff(sc.code.split('\n'), []).length) p.push(`the scope step of job ${j.name} is switched off or allowed to fail`); // cond:scope-off
    if (sc && users.some((s) => s.i <= sc.i && s !== sc)) p.push(`job ${j.name}: a step that reads steps.scope or is strict comes before the scope step`); // cond:scope-order
  }
  const required = [/runGameTestServer/, /check-gametest-result\.mjs/, /:forge:build/, /silent-override\.mjs|ci-scope\.mjs\s+lint\s+silent-override\b/, /residue\.mjs|ci-scope\.mjs\s+lint\s+residue\b/, /scan-paths\.mjs/, /ci-scope\.mjs\s+(?:status|lint|compile)\b/].flatMap((re) => matching(re));
  for (const st of required) { const rl = runLines(st); if (rl.some((l) => /\|\|/.test(l.replace(/\$\{\{[^}]*\}\}/g, 'X')))) p.push(`a required step has a || fallback (${st.code.split('\n')[0].trim().slice(0, 40)})`); } // cond:or-fallback
  for (const st of required) { const rl = runLines(st); if (rl.some((l) => /(?:;|&&)\s*exit\s+0\s*;?\s*(?:#.*)?$/.test(l) || /^\s*(?:-\s+)?(?:run:\s*)?exit(?:\s+0)?\s*(?:[;&#]|$)/.test(l))) p.push(`a required step ends in exit 0 (${st.code.split('\n')[0].trim().slice(0, 40)})`); } // cond:exit0
  for (const st of required) { const rl = runLines(st); if (rl.some((l) => /\bset\s+(?:\+[a-z]*e[a-z]*\b|\+o\s+errexit\b)/.test(l))) p.push(`a required step turns errexit off with set +e (${st.code.split('\n')[0].trim().slice(0, 40)})`); } // cond:set-e
  for (const st of required.filter((x) => !gts.includes(x))) if (pipeWithoutPipefail(st)) p.push(`a piped required step has no pipefail (use \`shell: bash\` in that step): ${st.code.split('\n')[0].trim().slice(0, 40)}`); // cond:pipefail-all
  const rss = matching(/check-gametest-result\.mjs/);
  if (!rss.length) p.push('the GameTest result is not checked'); // cond:no-result
  for (const rs of rss) {
    const before = gts.filter((g) => g.job === rs.job && g.i < rs.i);
    if (gts.length && !before.length) p.push('the GameTest result check does not come after a GameTest step of its own job'); // cond:result-order
    if (!/^\s*(?:-\s+)?if:\s*always\(\) && steps\.scope\.outputs\.full == 'true'\s*$/m.test(rs.code)) p.push("the GameTest result check has no if: always() && steps.scope.outputs.full == 'true' (a failed GameTest step would skip it)"); // cond:result-always
  }
  if (!matching(/:forge:build/).length) p.push('no build step'); // cond:no-build
  // CI scope: a step plays ONE role. A step that runs the build and also a Node check (or the scoped compile) would take the strict if: and skip the check until T18
  const ROLES = [/runGameTestServer/, /:forge:build/, /check-gametest-result\.mjs/, COMPILE_STEP, STATUS_STEP, /silent-override\.mjs|ci-scope\.mjs\s+lint\s+silent-override\b/, /residue\.mjs|ci-scope\.mjs\s+lint\s+residue\b/, /scan-paths\.mjs/];
  for (const st of all) if (ROLES.filter((re) => re.test(runLines(st).join('\n'))).length > 1) p.push(`one step plays more than one role (a strict or scoped step shared with a Node check): ${st.code.split('\n')[0].trim().slice(0, 40)}`); // cond:one-role
  // the ci-scope lint and compile steps are exactly their one command (no --root, no --control, no extra word)
  for (const st of all.filter((s) => /ci-scope\.mjs\s+(?:lint|compile)\b/.test(cmdOf(s)))) if (!(runLines(st).length === 1 && [runLines(st)[0]].some((l) => /^\s*(?:run:\s*)?node tools\/infra\/ci-scope\.mjs (?:lint (?:silent-override|residue)|compile)\s*$/.test(l)))) p.push(`a ci-scope lint or compile step is not exactly its one command: ${st.code.split('\n')[0].trim().slice(0, 40)}`); // cond:scope-exact
  // CI scope: the strict build and the GameTests carry exactly the full == true form, the scoped compile exactly the complement, and a job with a strict build also has a scoped compile
  for (const st of all.filter((s) => MUST_CARRY(cmdOf(s)))) if (!allowedIf(cmdOf(st)).some((v) => new RegExp(`^\\s*(?:-\\s+)?if:\\s*${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm').test(st.code))) p.push(`a strict or scoped step does not carry exactly the if: ${allowedIf(cmdOf(st))[0]} (${st.code.split('\n')[0].trim().slice(0, 40)})`); // cond:if-form
  if (!matching(COMPILE_STEP).length) p.push('no scoped compile step (node tools/infra/ci-scope.mjs compile)'); // cond:no-compile
  for (const j of jobs) if (j.steps.some((s) => /:forge:build/.test(cmdOf(s))) && !j.steps.some((s) => COMPILE_STEP.test(cmdOf(s)))) p.push(`job ${j.name} has a strict build but no scoped compile step`); // cond:compile-job
  for (const [re, name] of [[/silent-override\.mjs|ci-scope\.mjs\s+lint\s+silent-override\b/, 'silent-override lint'], [/residue\.mjs|ci-scope\.mjs\s+lint\s+residue\b/, 'residue scan'], [/scan-paths\.mjs/, 'path scan']]) if (!matching(re).length) p.push(`no ${name} step`); // cond:no-needle-step
  // a required step that is switched off or allowed to fail checks nothing: only its own exact if: (allowedIf) and continue-on-error false pass
  for (const [re, name] of [[/runGameTestServer/, 'GameTests'], [/check-gametest-result\.mjs/, 'GameTest result check'], [/:forge:build/, 'build'], [/silent-override\.mjs|ci-scope\.mjs\s+lint\s+silent-override\b/, 'silent-override lint'], [/residue\.mjs|ci-scope\.mjs\s+lint\s+residue\b/, 'residue scan'], [/scan-paths\.mjs/, 'path scan'], [COMPILE_STEP, 'scoped compile']]) {
    for (const st of matching(re)) if (switchedOff(st.code.split('\n'), allowedIf(cmdOf(st))).length) p.push(`the ${name} step is switched off or allowed to fail (${switchedOff(st.code.split('\n'), allowedIf(cmdOf(st))).join(', ')})`); // cond:step-off
  }
  return p;
}

if (process.argv.includes('--control')) {
  // under the mutation sweep this file runs from a temp copy, so the real repository is found through SWEEP_ORIGIN_DIR (the real tools/infra folder)
  const realRoot = process.env.SWEEP_ORIGIN_DIR ? path.resolve(process.env.SWEEP_ORIGIN_DIR, '../..') : repoRoot;
  const good = fs.readFileSync(path.join(realRoot, '.github/workflows/build.yml'), 'utf8').replace(/\r\n?/g, '\n'); // a CRLF checkout answers the same
  if (validate(good).length) { console.log('CONTROL FAILED precondition: the real workflow does not pass'); process.exit(1); }
  const sub = (a, b, base = good) => { if (!base.includes(a)) throw new Error(`control text not found: ${a.slice(0, 40)}`); return base.replace(a, () => b); };
  const rx = (re, b, base = good) => { if (!re.test(base)) throw new Error(`control pattern not found: ${re}`); return base.replace(re, typeof b === 'function' ? b : () => b); };
  const ON = 'on:\n  push:\n  pull_request:\n';
  const GT = '      - name: GameTests\n';
  const BUILD = '      - name: Build\n';
  const BUILDRUN = '        run: ./gradlew :forge:build --no-daemon\n';
  const inBuild = (...cmds) => sub(BUILDRUN, `        run: |\n${cmds.map((c) => `          ${c}\n`).join('')}`);
  const G = './gradlew :forge:build --no-daemon';
  const RS = '      - name: Check the GameTest result\n';
  const SCOPE = '      - name: CI scope\n        id: scope\n        run: node tools/infra/ci-scope.mjs status\n';
  const COMPILE = '      - name: Scoped compile\n';
  const FULLIF = "steps.scope.outputs.full == 'true'";
  const RSIF = `        if: always() && ${FULLIF}\n`;
  const BUILDIF = `        if: ${FULLIF}\n`;
  const noShell = rx(/        shell: bash\n/, '');
  const withCat = sub('2>&1 | tee build/logs/gametest.log', '2>&1 | cat > build/logs/gametest.log');
  const extra = (header, body = '    runs-on: ubuntu-latest\n    steps:\n      - run: ./gradlew :forge:runGameTestServer | tee build/logs/b.log\n') => `${good}${header}\n${body}`;
  const gtBlock = /      - name: GameTests[\s\S]*?(?=      - name: Check the GameTest result)/;
  const rsBlock = /      - name: Check the GameTest result\n[\s\S]*$/;
  // [cond, workflow text, a fragment of the message that only this condition gives]
  const bad = [];
  const add = (cond, text, msg) => bad.push([cond, text, msg]);
  // the YAML subset (every shape is a layout a real YAML parser could read as switching a job or step off, or as another trigger)
  for (const t of ['\u2028if: false', '\u0085if: false', '\uFEFFif: false', '\u00A0if: false']) add('ascii', sub(GT, `${GT}        ${t}\n`), 'printable ASCII');
  for (const t of ['? if\n        : false', '!!str if: false', '!!str continue-on-error: true', '"if": false', "'if': false", 'if : false', '<<: base', '? branches', '   odd: indentation']) add('form', sub(GT, `${GT}        ${t}\n`), 'not a whole-line comment');
  add('valuestart', sub(GT, `${GT}        - - if: false\n`), 'a value starts with');
  add('form', `${good}---\nname: second document\n`, 'not a whole-line comment');
  add('form', `%YAML 1.2\n${good}`, 'not a whole-line comment');
  add('valuestart', sub(GT, `${GT}        run: "echo\n          if: false"\n`), 'a value starts with');
  add('form', sub(ON, 'on:\n  push:\n    ? branches\n    : [main]\n  pull_request:\n'), 'not a whole-line comment');
  for (const v of ['!!str Build', '&b Build', '*b', '? Build', '"Build"', "'Build'", '{a: b}', '[a, b]', '%x', '@x', '`x']) add('valuestart', sub(BUILD, `      - name: ${v}\n`), 'a value starts with');
  add('valuestart', sub(BUILD, `${BUILD}        env:\n          - *alias\n`), 'a value starts with');
  add('comment', sub('    steps:\n', '    steps: # x\n'), 'trailing comment');
  add('comment', extra('  extra: # nightly'), 'trailing comment');
  add('comment', sub(ON, 'on: workflow_dispatch # not push\n'), 'trailing comment');
  add('comment', sub(ON, 'on: [pull_request] # push\n'), 'trailing comment');
  add('flow', sub(BUILD, `${BUILD}        env: x [a]\n`), 'flow value');
  add('flow', good + '  extra: {runs-on: ubuntu-latest, steps: [{run: ./gradlew :forge:runGameTestServer | tee build/logs/b.log}]}\n', 'flow value');
  add('flow', rx(gtBlock, '      - name: x\n        env: a {b}\n'), 'flow value');
  add('on-inline', sub(ON, 'on: workflow_dispatch\n'), 'inline on: must be');
  add('on-inline', sub(ON, 'on: {workflow_dispatch: {inputs: {push: {}}}}\n'), 'inline on: must be');
  add('jobheader', `${good}  extra: x\n`, 'not a plain job header');
  add('jobheader', extra('  "extra":'), 'not a plain job header');
  // triggers
  add('on-missing', sub(ON, ''), 'no on: block');
  add('push-inline', sub(ON, 'on: [pull_request]\n'), 'inline on: has no push');
  add('push-missing', sub(ON, 'on:\n  pull_request:\n'), 'no push: key');
  add('push-missing', sub(ON, 'on:\n  workflow_dispatch:\n    inputs:\n      push:\n        description: x\n'), 'no push: key');
  add('push-value', sub(ON, 'on:\n  push: x\n  pull_request:\n'), 'has a value');
  add('push-filter', sub('  push:\n', '  push:\n    branches:\n      - main\n'), 'has a filter');
  // Java
  const setupJava = '      - uses: actions/setup-java@v4\n        with:\n          distribution: temurin\n';
  add('java-setup', sub(BUILD, setupJava + BUILD), 'every setup-java step needs');
  add('java-file', sub(BUILD, setupJava + '          java-version: 17\n          java-version-file: .java-version\n' + BUILD), 'java-version-file is refused');
  add('form', sub(BUILD, `${BUILD}        -   name: x\n`), 'not a whole-line comment');
  add('java-none', sub('          java-version: 17\n', ''), 'no setup-java');
  add('java-not17', sub('java-version: 17', 'java-version: 21'), 'not the literal 17');
  add('java-not17', sub('java-version: 17', 'java-version: ${{ matrix.java }}'), 'not the literal 17');
  // jobs and steps
  add('no-job', sub('jobs:\n', 'jobz:\n'), 'has no job');
  add('job-nosteps', `${good}  extra:\n    runs-on: ubuntu-latest\n`, 'no plain steps');
  add('job-off', sub('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    if: false\n'), 'job build is switched off');
  add('job-off', sub('    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    continue-on-error: true\n'), 'job build is switched off');
  add('no-gametest', rx(gtBlock, ''), 'no runGameTestServer');
  add('no-result', sub('        run: node tools/infra/check-gametest-result.mjs', '        # run: node tools/infra/check-gametest-result.mjs'), 'result is not checked');
  const gtText = gtBlock.exec(good)[0];
  const rsText = rsBlock.exec(good)[0];
  add('result-order', good.replace(gtText, '').replace(rsText, '') + rsText + gtText, 'does not come after');
  add('result-always', sub(RSIF, ''), 'no if: always()');
  add('result-always', sub(RSIF, '        if: always()\n'), 'no if: always()');
  add('result-always', sub(RSIF, `        if: ${FULLIF}\n`), 'no if: always()');
  add('no-build', sub('./gradlew :forge:build', './gradlew :forge:assemble'), 'no build step');
  add('no-needle-step', sub('node tools/infra/scan-paths.mjs --history', 'echo skipped'), 'no path scan step');
  add('step-off', sub(GT, `${GT}        if: false\n`), 'is switched off or allowed');
  add('step-off', sub(BUILD, `${BUILD}        continue-on-error: true\n`), 'is switched off or allowed');
  add('valuestart', sub(BUILD, `${BUILD}        continue-on-error: 'true'\n`), 'a value starts with');
  add('step-off', sub(GT, `${GT}        if: \${{ !true }}\n`), 'is switched off or allowed');
  add('step-off', sub(RSIF, `        if: always() && ${FULLIF} && false\n`), 'is switched off or allowed');
  add('step-off', sub(COMPILE, `${COMPILE}        continue-on-error: true\n`), 'is switched off or allowed');
  add('step-off', sub(COMPILE + '        if: steps.scope.outputs.full != \'true\'\n', COMPILE + '        if: false\n'), 'is switched off or allowed');
  // CI scope: the scope step, its order, the exact if: forms, the scoped compile, the lint needles and the marker env
  add('scope-one', sub('        id: scope\n', ''), 'steps with id: scope');
  add('scope-one', sub(SCOPE, SCOPE + SCOPE), 'steps with id: scope');
  add('scope-one', extra('  extra:', `    runs-on: ubuntu-latest\n    steps:\n      - name: GameTests\n        if: ${FULLIF}\n        shell: bash\n        run: ./gradlew :forge:runGameTestServer | tee build/logs/b.log\n`), 'has 0 steps with id: scope');
  add('scope-run', sub('run: node tools/infra/ci-scope.mjs status', 'run: echo status'), 'is not exactly node tools/infra/ci-scope.mjs status');
  add('scope-off', sub('        id: scope\n', '        id: scope\n        continue-on-error: true\n'), 'scope step of job build is switched off');
  add('scope-off', sub('        id: scope\n', '        id: scope\n        if: always()\n'), 'scope step of job build is switched off');
  add('scope-order', sub(SCOPE, '').replace(BUILD, () => SCOPE + BUILD), 'comes before the scope step');
  add('if-form', sub(BUILDIF, ''), 'does not carry exactly');
  for (const v of ["steps.scope.outputs.full != 'true'", "steps.scope.outputs.full == 'false'", '${{ steps.scope.outputs.full == \'true\' }}', "steps.scop.outputs.full == 'true'", "steps.scope.outputs.ful == 'true'", 'always() && false', 'always()', "steps.scope.outputs.full == 'true' || true"]) add('if-form', sub(BUILDIF, `        if: ${v}\n`), 'does not carry exactly');
  add('if-form', sub(GT + BUILDIF, GT), 'does not carry exactly');
  add('if-form', sub(COMPILE + "        if: steps.scope.outputs.full != 'true'\n", COMPILE + '        if: always()\n'), 'does not carry exactly');
  add('if-form', sub(COMPILE + "        if: steps.scope.outputs.full != 'true'\n", COMPILE + "        if: steps.scope.outputs.full == 'true'\n"), 'does not carry exactly');
  add('no-compile', rx(/      - name: Scoped compile\n[\s\S]*?(?=      - name: Build\n)/, ''), 'no scoped compile step (node');
  add('compile-job', extra('  extra:', `    runs-on: ubuntu-latest\n    steps:\n      - run: ./gradlew :forge:build\n`), 'has a strict build but no scoped compile');
  add('no-needle-step', sub('node tools/infra/ci-scope.mjs lint silent-override', 'echo skipped'), 'no silent-override lint step');
  add('no-needle-step', sub('node tools/infra/ci-scope.mjs lint residue', 'echo skipped'), 'no residue scan step');
  for (const [a, b] of [['jobs:\n', 'env:\n  BIBLIOCRAFT_CI_SCOPED_COMPILE: 1\njobs:\n'], ['    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    env:\n      BIBLIOCRAFT_CI_SCOPED_COMPILE: 1\n'], [COMPILE, `${COMPILE}        env:\n          BIBLIOCRAFT_CI_SCOPED_COMPILE: '1'\n`]]) add('marker-env', sub(a, b), 'sets BIBLIOCRAFT_CI_SCOPED_COMPILE');
  // a step's role comes from its run: lines only, never from its name: (a name that mentions the build must not give a lint, the path scan or the scoped compile the strict if:)
  const SO = '      - name: Silent-override lint\n        if: always()\n';
  const PS = '      - name: Username and path scan\n        if: always()\n';
  add('step-off', sub(SO, `      - name: Silent-override lint (before :forge:build)\n        if: ${FULLIF}\n`), 'silent-override lint step is switched off');
  add('step-off', sub(PS, `      - name: Username and path scan (also runGameTestServer logs)\n        if: ${FULLIF}\n`), 'path scan step is switched off');
  add('if-form', sub(COMPILE + "        if: steps.scope.outputs.full != 'true'\n", `      - name: Scoped compile (stands in for :forge:build)\n        if: ${FULLIF}\n`), 'does not carry exactly');
  add('scope-exact', sub('        run: node tools/infra/ci-scope.mjs lint residue\n', '        run: |\n          node tools/infra/ci-scope.mjs lint residue\n          echo done\n'), 'not exactly its one command');
  add('scope-run', sub('        run: node tools/infra/ci-scope.mjs status\n', '        run: |\n          node tools/infra/ci-scope.mjs status\n          echo full=false >> "$GITHUB_OUTPUT"\n'), 'is not exactly node tools/infra/ci-scope.mjs status');
  add('fetch-depth', sub('        with:\n          fetch-depth: 0\n', ''), 'needs fetch-depth: 0');
  add('fetch-depth', sub('fetch-depth: 0', 'fetch-depth: 1'), 'needs fetch-depth: 0');
  // one role per step: the build with the path scan, a lint or the scoped compile inside it (the separate steps removed)
  const stripSteps = (text, names) => names.reduce((txt, n) => rx(new RegExp(`      - name: ${n}\\n[\\s\\S]*?(?=      - name: )`), '', txt), text);
  const buildRunning = (cmds, base) => rx(/      - name: Build\n[\s\S]*?(?=      - name: GameTests\n)/, `      - name: Build\n        if: ${FULLIF}\n        run: |\n${cmds.map((c) => `          ${c}\n`).join('')}`, base);
  add('one-role', buildRunning(['node tools/infra/scan-paths.mjs --history', 'node tools/infra/ci-scope.mjs lint silent-override', 'node tools/infra/ci-scope.mjs lint residue', './gradlew :forge:build --no-daemon'], stripSteps(good, ['Username and path scan', 'Silent-override lint', '1.21 residue scan'])), 'plays more than one role');
  add('one-role', buildRunning(['node tools/infra/ci-scope.mjs compile', './gradlew :forge:build --no-daemon'], stripSteps(good, ['Scoped compile'])), 'plays more than one role');
  add('one-role', sub(BUILDIF + '        run: ./gradlew :forge:build --no-daemon\n', BUILDIF + '        run: |\n          node tools/infra/ci-scope.mjs compile\n          ./gradlew :forge:build --no-daemon\n'), 'plays more than one role');
  add('one-role', sub('        run: node tools/infra/ci-scope.mjs lint residue\n', '        run: |\n          node tools/infra/ci-scope.mjs lint residue\n          node tools/infra/scan-paths.mjs --history\n'), 'plays more than one role');
  add('scope-exact', sub('run: node tools/infra/ci-scope.mjs lint residue', 'run: node tools/infra/ci-scope.mjs lint residue --root build'), 'not exactly its one command');
  add('scope-exact', sub('run: node tools/infra/ci-scope.mjs lint silent-override', 'run: node tools/infra/ci-scope.mjs lint silent-override --control'), 'not exactly its one command');
  add('scope-exact', sub('run: node tools/infra/ci-scope.mjs compile', 'run: node tools/infra/ci-scope.mjs compile --control'), 'not exactly its one command');
  // the compile-errors switch in a workflow env: (workflow, job or step level)
  for (const [a, b] of [['jobs:\n', 'env:\n  BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: 1\njobs:\n'], ['    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    env:\n      BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: 1\n'], [BUILD, `${BUILD}        env:\n          BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: '1'\n`]]) add('compile-errors-env', sub(a, b), 'sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED');
  // shell tricks that make a required step pass whatever happens
  const endOfLine = (needle, tail, base = good) => { const i = base.indexOf(needle); const e = base.indexOf('\n', i); return base.slice(0, e) + tail + base.slice(e); };
  // the bare lint scripts are still accepted in place of the ci-scope forms: the shell tricks stay planted on them
  const bare = sub('node tools/infra/ci-scope.mjs lint silent-override', 'node tools/port-helper/lint/silent-override.mjs', sub('node tools/infra/ci-scope.mjs lint residue', 'node tools/port-helper/lint/residue.mjs'));
  const SHELLED = [[':forge:build', 'Build'], ['ci-scope.mjs lint silent-override', 'silent-override'], ['ci-scope.mjs lint residue', 'residue'], ['ci-scope.mjs status', 'scope'], ['ci-scope.mjs compile', 'scoped compile'], ['scan-paths.mjs --history', 'path scan'], ['check-gametest-result.mjs build/logs/gametest.log', 'result check'], ['runGameTestServer --no-daemon 2>&1 | tee build/logs/gametest.log', 'GameTests']];
  for (const needle of ['lint/silent-override.mjs', 'lint/residue.mjs']) {
    for (const tail of [' || true', ' || echo skipped', ' || :']) add('or-fallback', endOfLine(needle, tail, bare), 'has a || fallback');
    add('exit0', endOfLine(needle, '; exit 0', bare), 'ends in exit 0');
    add('exit0', endOfLine(needle, ' && exit 0', bare), 'ends in exit 0');
  }
  // an env: entry named run: above the real run: must not be read as the command (round 3, Low 1)
  add('or-fallback', sub(BUILDRUN, '        env:\n          run: ./gradlew :forge:build --no-daemon\n        run: ./gradlew :forge:build --no-daemon || true\n'), 'has a || fallback');
  for (const [needle] of SHELLED) {
    for (const tail of [' || true', ' || echo skipped', ' || :']) add('or-fallback', endOfLine(needle, tail), 'has a || fallback');
    add('exit0', endOfLine(needle, '; exit 0'), 'ends in exit 0');
    add('exit0', endOfLine(needle, ' && exit 0'), 'ends in exit 0');
  }
  add('exit0', inBuild(G, 'exit 0'), 'ends in exit 0');
  add('exit0', inBuild('exit 0', G), 'ends in exit 0');
  add('exit0', endOfLine(':forge:build', '; exit 0;'), 'ends in exit 0');
  add('exit0', endOfLine(':forge:build', '  && exit 0  # until T18'), 'ends in exit 0');
  add('exit0', inBuild(G, 'exit 0  # until T18'), 'ends in exit 0');
  add('exit0', inBuild(G, 'exit 0;'), 'ends in exit 0');
  add('exit0', inBuild(G, 'exit'), 'ends in exit 0');
  add('exit0', sub(BUILDRUN, '        run: exit 0; ./gradlew :forge:build --no-daemon\n'), 'ends in exit 0');
  add('set-e', inBuild('set +o errexit', G), 'set +e');
  add('set-e', inBuild('set +ex', G), 'set +e');
  add('set-e', inBuild('set +e', G), 'set +e');
  add('pipefail-all', sub(':forge:build', ':forge:build | tee build/logs/build.log'), 'no pipefail');
  add('pipefail-all', sub('scan-paths.mjs --history', 'scan-paths.mjs --history | cat'), 'no pipefail');
  // pipefail: the piped GameTest run must fail on Gradle's own exit code
  const pipe = ['pipefail', ''];
  add('pipefail', noShell, 'no pipefail');
  add('pipefail', sub(BUILD, `${BUILD}        shell: bash\n`, noShell), 'no pipefail');
  add('pipefail', sub('        shell: bash\n', '        # pipefail is not set here\n'), 'no pipefail');
  add('pipefail', sub('2>&1 | tee', '|& tee', noShell), 'no pipefail');
  add('pipefail', sub('--no-daemon 2>&1 | tee build/logs/gametest.log', '--no-daemon 2>&1 \\\n            | tee build/logs/gametest.log', noShell), 'no pipefail');
  add('pipefail', rx(/(steps:\n)([\s\S]*)$/, (m0, h, rest) => h + rest.split('\n').map((l) => l.replace(/^  /, '')).join('\n'), noShell), 'no pipefail');
  add('pipefail', sub('        shell: bash\n', '', withCat), 'no pipefail');
  add('pipefail', sub('        shell: bash\n', '          shell: bash\n', withCat), 'no pipefail');
  add('pipefail', sub('          ./gradlew :forge:runGameTestServer --no-daemon 2>&1 | tee build/logs/gametest.log', '          ./gradlew :forge:runGameTestServer --no-daemon 2>&1 | tee build/logs/gametest.log\n          set -o pipefail', noShell), 'no pipefail');
  add('pipefail', sub(GT, '      - name: Decoy GameTests\n        shell: bash\n        run: ./gradlew :forge:runGameTestServer --dry-run | tee build/logs/decoy.log\n' + GT, noShell), 'no pipefail');
  add('pipefail', extra('  extra:'), 'no pipefail');
  // forge/build.gradle: the guard against the compile-errors switch on GitHub Actions is present, and removing it (or its throw) is refused
  const gradleText = fs.readFileSync(path.join(realRoot, 'forge', 'build.gradle'), 'utf8').replace(/\r\n?/g, '\n');
  const OUTER = "if (compileErrorsExpected && System.getenv('GITHUB_ACTIONS') == 'true' && !ciScopedCompile) {";
  const MARKER = 'if (ciScopedMarker && !compileErrorsExpected) {';
  const gmut = (a, b) => { if (!gradleText.includes(a)) throw new Error(`guard control text not found: ${a.slice(0, 40)}`); return guardProblems(gradleText.replace(a, () => b)).length; };
  const gblock = (head) => gradleText.replace(new RegExp(head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?\\n\\}\\n'), () => '');
  const guardOk = guardProblems(gradleText).length === 0
    && guardProblems(gblock(OUTER)).length === 1
    && gmut(OUTER + '\n    throw new GradleException(', OUTER + '\n    println(') === 1
    && gmut("System.getenv('GITHUB_ACTIONS') == 'true' && !ciScopedCompile", 'false && !ciScopedCompile') === 1
    && gmut(OUTER, "if (compileErrorsExpected && System.getenv('GITHUB_ACTIONS') == 'true') {") === 1 // an unconditional guard is a different text: refused, so the exception cannot be dropped silently either
    && guardProblems(gblock(MARKER)).length === 1
    && gmut(MARKER + '\n    throw new GradleException(', MARKER + '\n    println(') === 1
    && gmut("System.getenv('BIBLIOCRAFT_CI_SCOPED_COMPILE') == '1'", "System.getenv('X') == '1'") === 1
    && gmut("':forge:compileTestJava']", "':forge:compileTestJava', ':forge:build']") === 1
    && gmut("':forge:compileApiJava', ", '') === 1
    && gmut("':forge:compileTestJava']", "':forge:compileTestJava', \":forge:build\"]") === 1
    && gmut('outputs.upToDateWhen { false }', 'outputs.upToDateWhen { true }') === 1
    && gmut('ciScopedMarker && (gradle.startParameter.taskNames as Set) == ciScopedTasks', 'ciScopedMarker') === 1;
  const refused = bad.filter(([, text, msg]) => !validate(text).some((x) => x.includes(msg)));
  const okWorkflows = [sub('      - name: Silent-override lint\n', '      - name: Silent-override lint (before :forge:build)\n'), bare, sub(BUILD, `${BUILD}        env:\n          GRADLE_OPTS: \${{ vars.X || '-Xmx3g' }}\n`), inBuild('set -euo pipefail', G), inBuild('set +x', G), good, good.replace(/\n/g, '\r\n'), withCat, sub('          mkdir -p build/logs', '          set -o pipefail\n          mkdir -p build/logs', noShell), sub('# the cheap checks', '# a comment with ? if and { [ & * ! % @ is fine\n      # the cheap checks')];
  process.exit(reportControl('check-ci', [
    ['a workflow on Java 21 is refused, and the real workflow, its CRLF copy, a pipe to cat under shell: bash, a set -o pipefail before the pipe and a comment holding YAML punctuation, set -euo pipefail, set +x and a ${{ a || b }} expression all pass', validate(bad.find((b) => b[0] === 'java-not17')[1]).some((x) => x.includes('not the literal 17')) && okWorkflows.every((w) => validate(w).length === 0)],
    [`every planted workflow fault is refused with its own message (${bad.length} workflows, one marked condition each: the YAML subset, the triggers, Java, jobs and steps switched off, pipefail, the shell tricks ||, exit 0 and set +e in every required step, the compile-errors switch in an env: and the build.gradle guard), and ${refused.length} escaped`, refused.length === 0 && guardOk && new Set(bad.map((b) => b[0])).size >= 40],
  ], 2));
} else {
  const dir = path.join(repoRoot, '.github/workflows');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)) : [];
  if (!files.length) { console.log('CI CONFIG FAILED no workflow'); process.exit(1); }
  const gradleFile = path.join(repoRoot, 'forge', 'build.gradle');
  const gradleProblems = fs.existsSync(gradleFile) ? guardProblems(fs.readFileSync(gradleFile, 'utf8')) : ['forge/build.gradle does not exist'];
  const problems = gradleProblems.concat(files.flatMap((f) => validate(read(path.join('.github/workflows', f))).map((x) => `${f}: ${x}`)));
  if (problems.length) { console.log('CI CONFIG FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`CI CONFIG OK ${files.join(', ')}: Java 17 on push, GameTests with a checked result, Node checks`);
}
