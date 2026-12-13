// G15: the CI workflow builds with a literal Java 17 on every push (a bare push: trigger, no filter), runs runGameTestServer and checks its result
// afterwards under if: always(), and runs the Node checks (silent-override lint, residue scan, path scan), in every job and every matching step, none
// of them switched off or allowed to fail; a piped GameTest run needs pipefail before the pipe.
// This is NOT a YAML parser: it accepts a canonical subset and refuses every other line (fail closed), so a layout a real YAML parser would read
// differently cannot hide a switched-off job or step. The workflow text is first reduced to printable ASCII plus LF (CRLF is normalised); outside
// block scalars (run: |) every line is a whole-line comment, \`key:\` or \`key: value\` or \`- value\` with even indentation and exactly one space after
// the dash, and a value never starts with ! & * ? " ' { [ % @ or a backtick, nor a dash followed by a space, nor a lone dash (except the on: list). Every refusal is one line marked \`// cond:<name>\`;
// --control plants each of them and tools/infra/mutation-sweep.mjs removes them one at a time (each mutant must make the control fail).
// Every required step (build, GameTests, result check, the three Node-check steps) is also refused if its command lines have a `||` anywhere, end in
// `exit 0` (with or without `;` or a comment) or a lone `exit`, or turn errexit off (`set +e`, `set +ex`, `set +o errexit`), and any pipe in them needs pipefail.
// It guards against MISTAKES, not deliberate evasion (R23). ACCEPTED BY DESIGN (Info; re-read whenever this checker changes):
//  - YAML tags and anchors after an extra-space dash (`-   !!str if: false`, `-   &a ...`): crafted input (the extra space is refused anyway);
//  - a decoy copy of the steps inside a block-scalar body, and Java 17 present only inside a scalar;
//  - key case and duplicate keys (`If:`, `Continue-On-Error:`, a duplicate `run:`, `on:`, `push:`, `jobs:` or job id): GitHub most likely rejects these loudly;
//  - `run: echo tools/infra/scan-paths.mjs` counted as the path scan, and `set +o pipefail` after `shell: bash`: both need deliberate disabling;
//  - a required-step fallback that needs deliberate crafting (`||` split over a line continuation, `exit 0` hidden in an alias or a sourced script,
//    `if ! ./gradlew ...; then` around the command, Gradle --dry-run or -m, a required command replaced by `true # ...` or kept only inside an echo:
//    this applies to all six required steps);
//  - the compile-errors switch under a lowercase env key, a build.gradle guard hidden in a /* */ comment or a dead block, and how compileErrorsExpected is defined
//    (the check reads the guard's text only; whether Gradle refuses is proven at T18);
//  - two text-only narrowings against the committed checker: a `# java-version: 21` comment and `run: echo java-version: 21` pass; neither changes the Java used.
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

// allow-list for a job or a required step: no `if:` except exactly always() (a step only), continue-on-error absent or exactly false
function switchedOff(lines, allowAlways) {
  const out = [];
  for (const l of lines) {
    const m = /^\s*(?:-\s+)?(if|continue-on-error):\s*(.*?)\s*$/.exec(l);
    if (m && m[1] === 'if' && !(allowAlways && m[2] === 'always()')) out.push(`if: ${m[2]}`);
    if (m && m[1] === 'continue-on-error' && m[2] !== 'false') out.push(`continue-on-error: ${m[2]}`);
  }
  return out;
}

// the command lines of a step (not its keys, not the block-scalar opener)
function runLines(step) { return step.code.split('\n').filter((l) => !BLOCK_START.test(l) && !/^\s*(?:-\s+)?(name|shell|if|continue-on-error|uses|with):/.test(l)); }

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
export function guardProblems(gradleText) {
  const p = [];
  const lines = gradleText.replace(/\r\n?/g, '\n').split('\n').filter((l) => !/^\s*\/\//.test(l));
  const at = lines.findIndex((l) => /^\s*if\s*\(\s*compileErrorsExpected\s*&&\s*System\.getenv\('GITHUB_ACTIONS'\)\s*==\s*'true'\s*\)\s*\{\s*$/.test(l));
  if (at < 0 || !/throw new GradleException\(/.test(lines[at + 1] || '')) p.push('forge/build.gradle does not throw when GITHUB_ACTIONS is true and BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED is set'); // cond:guard-present
  return p;
}

export function validate(raw) {
  const text = raw.replace(/\r\n?/g, '\n'); // a Windows checkout has CRLF
  const p = subsetProblems(text);
  p.push(...pushProblems(text));
  const code = stripComments(text).join('\n');
  if (/BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED/.test(code)) p.push('the workflow sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED (javac errors would not fail the build in CI)'); // cond:compile-errors-env
  const javas = [...code.matchAll(/^\s*(?:-\s+)?java-version:\s*(.*?)\s*$/gm)].map((m) => m[1]);
  if (!javas.length) p.push('no setup-java java-version'); // cond:java-none
  const setups = [];
  for (const j of jobsOf(text)) setups.push(...j.steps.filter((st) => /^\s*(?:-\s+)?uses:\s*actions\/setup-java\b/m.test(st.code)));
  for (const st of setups) if (!/^\s*java-version:\s*17\s*$/m.test(st.code)) p.push('every setup-java step needs its own literal `java-version: 17`'); // cond:java-setup
  if (/java-version-file/.test(code)) p.push('java-version-file is refused (the Java version must be the literal java-version: 17)'); // cond:java-file
  for (const v of javas) if (v !== '17') p.push(`java-version ${v} is not the literal 17`); // cond:java-not17
  const jobs = jobsOf(text);
  if (!jobs.length) p.push('the workflow has no job'); // cond:no-job
  for (const j of jobs) if (!j.hasSteps) p.push(`job ${j.name} has no plain steps: or uses:`); // cond:job-nosteps
  for (const j of jobs) if (switchedOff(j.direct, false).length) p.push(`job ${j.name} is switched off or allowed to fail (${switchedOff(j.direct, false).join(', ')})`); // cond:job-off
  const all = jobs.flatMap((j) => j.steps.map((s, i) => ({ ...s, job: j, i })));
  const matching = (re) => all.filter((s) => re.test(s.code));
  const gts = matching(/runGameTestServer/);
  if (!gts.length) p.push('no runGameTestServer step'); // cond:no-gametest
  // a piped GameTest run must fail on Gradle's own exit code (pipefail), not the pipe's last command: `shell: bash` at the step's key indent (adds -eo pipefail)
  // or set -o pipefail before the pipe, judged on EVERY step that runs it (not another step, not a comment)
  for (const st of gts) if (pipeWithoutPipefail(st)) p.push('the piped GameTest run has no pipefail (use `shell: bash` in that step)'); // cond:pipefail
  // every required step: no shell trick that makes it exit 0 whatever happens, and a pipe in it needs pipefail like the GameTest step
  const required = [/runGameTestServer/, /check-gametest-result\.mjs/, /:forge:build/, /silent-override\.mjs/, /residue\.mjs/, /scan-paths\.mjs/].flatMap((re) => matching(re));
  for (const st of required) { const rl = runLines(st); if (rl.some((l) => /\|\|/.test(l.replace(/\$\{\{[^}]*\}\}/g, 'X')))) p.push(`a required step has a || fallback (${st.code.split('\n')[0].trim().slice(0, 40)})`); } // cond:or-fallback
  for (const st of required) { const rl = runLines(st); if (rl.some((l) => /(?:;|&&)\s*exit\s+0\s*;?\s*(?:#.*)?$/.test(l) || /^\s*(?:-\s+)?(?:run:\s*)?exit(?:\s+0)?\s*(?:[;&#]|$)/.test(l))) p.push(`a required step ends in exit 0 (${st.code.split('\n')[0].trim().slice(0, 40)})`); } // cond:exit0
  for (const st of required) { const rl = runLines(st); if (rl.some((l) => /\bset\s+(?:\+[a-z]*e[a-z]*\b|\+o\s+errexit\b)/.test(l))) p.push(`a required step turns errexit off with set +e (${st.code.split('\n')[0].trim().slice(0, 40)})`); } // cond:set-e
  for (const st of required.filter((x) => !gts.includes(x))) if (pipeWithoutPipefail(st)) p.push(`a piped required step has no pipefail (use \`shell: bash\` in that step): ${st.code.split('\n')[0].trim().slice(0, 40)}`); // cond:pipefail-all
  const rss = matching(/check-gametest-result\.mjs/);
  if (!rss.length) p.push('the GameTest result is not checked'); // cond:no-result
  for (const rs of rss) {
    const before = gts.filter((g) => g.job === rs.job && g.i < rs.i);
    if (gts.length && !before.length) p.push('the GameTest result check does not come after a GameTest step of its own job'); // cond:result-order
    if (!/^\s*(?:-\s+)?if:\s*always\(\)\s*$/m.test(rs.code)) p.push('the GameTest result check has no if: always() (a failed GameTest step would skip it)'); // cond:result-always
  }
  if (!matching(/:forge:build/).length) p.push('no build step'); // cond:no-build
  for (const [re, name] of [[/silent-override\.mjs/, 'silent-override lint'], [/residue\.mjs/, 'residue scan'], [/scan-paths\.mjs/, 'path scan']]) if (!matching(re).length) p.push(`no ${name} step`); // cond:no-needle-step
  // a required step that is switched off or allowed to fail checks nothing: only an exact `if: always()` and continue-on-error false pass
  for (const [re, name] of [[/runGameTestServer/, 'GameTests'], [/check-gametest-result\.mjs/, 'GameTest result check'], [/:forge:build/, 'build'], [/silent-override\.mjs/, 'silent-override lint'], [/residue\.mjs/, 'residue scan'], [/scan-paths\.mjs/, 'path scan']]) {
    for (const st of matching(re)) if (switchedOff(st.code.split('\n'), true).length) p.push(`the ${name} step is switched off or allowed to fail (${switchedOff(st.code.split('\n'), true).join(', ')})`); // cond:step-off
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
  const RS = '      - name: Check the GameTest result\n';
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
  add('result-always', sub(`${RS}        if: always()\n`, RS), 'no if: always()');
  add('no-build', sub('./gradlew :forge:build', './gradlew :forge:assemble'), 'no build step');
  add('no-needle-step', sub('node tools/infra/scan-paths.mjs --history', 'echo skipped'), 'no path scan step');
  add('step-off', sub(GT, `${GT}        if: false\n`), 'is switched off or allowed');
  add('step-off', sub(BUILD, `${BUILD}        continue-on-error: true\n`), 'is switched off or allowed');
  add('valuestart', sub(BUILD, `${BUILD}        continue-on-error: 'true'\n`), 'a value starts with');
  add('step-off', sub(GT, `${GT}        if: \${{ !true }}\n`), 'is switched off or allowed');
  add('step-off', sub(`${RS}        if: always()\n`, `${RS}        if: always() && false\n`), 'is switched off or allowed');
  // the compile-errors switch in a workflow env: (workflow, job or step level)
  for (const [a, b] of [['jobs:\n', 'env:\n  BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: 1\njobs:\n'], ['    runs-on: ubuntu-latest\n', '    runs-on: ubuntu-latest\n    env:\n      BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: 1\n'], [BUILD, `${BUILD}        env:\n          BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED: '1'\n`]]) add('compile-errors-env', sub(a, b), 'sets BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED');
  // shell tricks that make a required step pass whatever happens
  const endOfLine = (needle, tail) => { const i = good.indexOf(needle); const e = good.indexOf('\n', i); return good.slice(0, e) + tail + good.slice(e); };
  const SHELLED = [[':forge:build', 'Build'], ['silent-override.mjs', 'silent-override'], ['residue.mjs', 'residue'], ['scan-paths.mjs --history', 'path scan'], ['check-gametest-result.mjs build/logs/gametest.log', 'result check'], ['runGameTestServer --no-daemon 2>&1 | tee build/logs/gametest.log', 'GameTests']];
  for (const [needle] of SHELLED) {
    for (const tail of [' || true', ' || echo skipped', ' || :']) add('or-fallback', endOfLine(needle, tail), 'has a || fallback');
    add('exit0', endOfLine(needle, '; exit 0'), 'ends in exit 0');
    add('exit0', endOfLine(needle, ' && exit 0'), 'ends in exit 0');
  }
  add('exit0', sub(BUILD, `${BUILD}        run: |\n          exit 0\n`), 'ends in exit 0');
  add('exit0', endOfLine(':forge:build', '; exit 0;'), 'ends in exit 0');
  add('exit0', endOfLine(':forge:build', '  && exit 0  # until T18'), 'ends in exit 0');
  add('exit0', sub(BUILD, `${BUILD}        run: |\n          exit 0  # until T18\n`), 'ends in exit 0');
  add('exit0', sub(BUILD, `${BUILD}        run: |\n          exit 0;\n`), 'ends in exit 0');
  add('exit0', sub(BUILD, `${BUILD}        run: |\n          exit\n`), 'ends in exit 0');
  add('exit0', sub(BUILD, `${BUILD}        run: exit 0; ./gradlew :forge:build\n`), 'ends in exit 0');
  add('set-e', sub(BUILD, `${BUILD}        run: |\n          set +o errexit\n          ./gradlew :forge:build\n`), 'set +e');
  add('set-e', sub(BUILD, `${BUILD}        run: |\n          set +ex\n          ./gradlew :forge:build\n`), 'set +e');
  add('set-e', sub('      - name: Build\n', '      - name: Build\n        run: |\n          set +e\n          ./gradlew :forge:build\n'), 'set +e');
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
  const guardOk = guardProblems(gradleText).length === 0
    && guardProblems(gradleText.replace(/if \(compileErrorsExpected && System\.getenv\('GITHUB_ACTIONS'\) == 'true'\) \{[\s\S]*?\n\}\n/, '')).length === 1
    && guardProblems(gradleText.replace('throw new GradleException(', 'println(')).length === 1
    && guardProblems(gradleText.replace("System.getenv('GITHUB_ACTIONS') == 'true'", 'false')).length === 1;
  const refused = bad.filter(([, text, msg]) => !validate(text).some((x) => x.includes(msg)));
  const okWorkflows = [sub(BUILD, `${BUILD}        env:\n          GRADLE_OPTS: \${{ vars.X || '-Xmx3g' }}\n`), sub(BUILD, `${BUILD}        run: |\n          set -euo pipefail\n`), sub(BUILD, `${BUILD}        run: |\n          set +x\n`), good, good.replace(/\n/g, '\r\n'), withCat, sub('          mkdir -p build/logs', '          set -o pipefail\n          mkdir -p build/logs', noShell), sub('# the cheap checks', '# a comment with ? if and { [ & * ! % @ is fine\n      # the cheap checks')];
  process.exit(reportControl('check-ci', [
    ['a workflow on Java 21 is refused, and the real workflow, its CRLF copy, a pipe to cat under shell: bash, a set -o pipefail before the pipe and a comment holding YAML punctuation, set -euo pipefail, set +x and a ${{ a || b }} expression all pass', validate(bad.find((b) => b[0] === 'java-not17')[1]).some((x) => x.includes('not the literal 17')) && okWorkflows.every((w) => validate(w).length === 0)],
    [`every planted workflow fault is refused with its own message (${bad.length} workflows, one marked condition each: the YAML subset, the triggers, Java, jobs and steps switched off, pipefail, the shell tricks ||, exit 0 and set +e in every required step, the compile-errors switch in an env: and the build.gradle guard), and ${refused.length} escaped`, refused.length === 0 && guardOk && new Set(bad.map((b) => b[0])).size >= 32],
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
