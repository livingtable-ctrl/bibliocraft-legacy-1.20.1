// T6 upstream-fixes: the judge of T22. Every upstream commit after 52b2346 is classified, the six named SHAs are settled, the existing tests are untouched.
//   node tools/port-helper/compare/upstream-fixes.mjs --check <note> --min-commits N --require sha,sha,...
//   node tools/port-helper/compare/upstream-fixes.mjs --check-revlist <note> --min-commits N [--plant]
//   node tools/port-helper/compare/upstream-fixes.mjs --tests-unchanged <port/notes/T17/review.md>
//   node tools/port-helper/compare/upstream-fixes.mjs --plant <note>          two planted faults on a temp copy of the note
//   node tools/port-helper/compare/upstream-fixes.mjs --control               three selftest cases on a synthetic temp repository
//
// The note (port/notes/T22/upstream-fixes.md) holds
//   - the line `Command: git rev-list --count 52b2346a13ca9406a0ff3c24c07dfd6e4414d159..upstream/main` and the line `Output: <n>`;
//   - one table row per upstream commit, `| <sha, at least 7 hex> | <class> | <detail> |`, where class is one of
//       already-present   detail names where the port has the fix (a commit sha or file)
//       taken             detail is `test: <GameTest method name>`; the method must exist in forge/src/test/java and be in the last passed run
//       declined          detail is `ruling: <who, what>` (10 or more characters)
//       known-difference  detail is `ruling: <who, what>` (10 or more characters)
//       not-relevant      detail is a reason of 10 or more characters (docs, CI, 26.1-only code)
// The commits are `git rev-list upstream/main upstream/dev/v2 ^<base>`; a missing ref is a failure, never a pass.
// The last passed run is build/gametest-last-run.json written by tools/gametest/check-gametests.mjs: { "passed": [names] }.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, norm, parseArgs, repoRoot, reportControl, rmDir, tmpDir, UPSTREAM_BASE } from './lib.mjs';

const REFS = ['upstream/main', 'upstream/dev/v2'];
export const CLASSES = ['already-present', 'taken', 'declined', 'known-difference', 'not-relevant'];

function runGit(args, { cwd = repoRoot, env = process.env } = {}) {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 1 << 28, shell: process.platform === 'win32' && env !== process.env });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${(r.stderr || '').trim().split('\n')[0]}`);
  return r.stdout;
}

export function parseNote(text) {
  const t = norm(text);
  const command = /^Command:\s*(.+?)\s*$/m.exec(t)?.[1] ?? null;
  const output = /^Output:\s*(\d+)\s*$/m.exec(t)?.[1] ?? null;
  const rows = [];
  for (const line of t.split('\n')) {
    const c = line.split('|').map((x) => x.trim());
    if (c.length >= 5 && c[0] === '' && /^[0-9a-f]{7,40}$/.test(c[1])) rows.push({ sha: c[1], cls: c[2], detail: c[3] });
  }
  return { command, output, rows };
}

export function commitList(ctx) {
  for (const ref of REFS) {
    try { runGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], ctx); } catch { throw new Error(`ref ${ref} is missing in this repository (fetch upstream main and dev/v2 first)`); }
  }
  return runGit(['rev-list', ...REFS, `^${ctx.base || UPSTREAM_BASE}`], ctx).split('\n').filter(Boolean);
}

function testMethods(testRoot) {
  const names = new Set();
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.java')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/@GameTest\b[^)]*\)?[\s\S]{0,200}?\bvoid\s+([A-Za-z0-9_]+)\s*\(/g)) names.add(m[1]);
    }
  };
  walk(testRoot);
  return names;
}

export function check(note, ctx, { min = 0, require = [] } = {}) {
  const lines = [];
  const { rows } = parseNote(note);
  let commits;
  try { commits = commitList(ctx); } catch (e) { return { lines: [`NO-REFS ${e.message}`], n: 0 }; }
  if (commits.length < min) lines.push(`TOO-FEW ${commits.length} commits, at least ${min} expected`);
  const match = (sha) => rows.filter((r) => sha.startsWith(r.sha));
  const tests = testMethods(ctx.testRoot || path.join(repoRoot, 'forge', 'src', 'test', 'java'));
  let passed = null;
  try { passed = new Set(JSON.parse(fs.readFileSync(ctx.lastRun || path.join(repoRoot, 'build', 'gametest-last-run.json'), 'utf8')).passed); } catch { /* no run recorded */ }
  const rowOk = (r) => {
    if (!CLASSES.includes(r.cls)) return `class "${r.cls}" is not one of ${CLASSES.join(', ')}`;
    if (r.cls === 'taken') {
      const m = /^test:\s*([A-Za-z0-9_]+)$/.exec(r.detail);
      if (!m) return 'taken needs "test: <GameTest method>"';
      if (!tests.has(m[1])) return `GameTest ${m[1]} does not exist in forge/src/test/java`;
      if (!passed) return 'no passed run recorded (build/gametest-last-run.json)';
      if (!passed.has(m[1])) return `GameTest ${m[1]} is not in the last passed run`;
    } else if (r.cls === 'already-present') { if (r.detail.length < 7) return 'already-present needs the commit or file that holds the fix'; }
    else if (r.cls === 'declined' || r.cls === 'known-difference') { if (!/^ruling:\s*.{10,}$/.test(r.detail)) return `${r.cls} needs "ruling: <who, what>" of 10 or more characters`; }
    else if (r.detail.length < 10) return 'not-relevant needs a reason of 10 or more characters';
    return null;
  };
  for (const c of commits) {
    const m = match(c);
    if (!m.length) lines.push(`UNCLASSIFIED ${c.slice(0, 10)}`);
    else if (m.length > 1) lines.push(`DUPLICATE-ROW ${c.slice(0, 10)}`);
    else { const e = rowOk(m[0]); if (e) lines.push(`BAD-ROW ${c.slice(0, 10)}: ${e}`); }
  }
  for (const r of rows) if (!commits.some((c) => c.startsWith(r.sha))) lines.push(`STALE-ROW ${r.sha}: not an upstream commit after the base`);
  let settled = 0;
  for (const s of require) {
    const full = (() => { try { return runGit(['rev-parse', '--verify', '--quiet', `${s}^{commit}`], ctx).trim(); } catch { return null; } })();
    const m = rows.filter((r) => (full || s).startsWith(r.sha) || r.sha.startsWith(s));
    if (!full) lines.push(`NAMED-MISSING ${s}: not a commit of this repository`);
    else if (!commits.includes(full) && !m.length) lines.push(`NAMED-NOT-UPSTREAM ${s}: not after the base`);
    else if (!m.length) lines.push(`NAMED-UNSETTLED ${s}: no row`);
    else if (!['already-present', 'taken', 'known-difference'].includes(m[0].cls)) lines.push(`NAMED-UNSETTLED ${s}: class ${m[0].cls}`);
    else if (rowOk(m[0])) lines.push(`NAMED-UNSETTLED ${s}: ${rowOk(m[0])}`);
    else settled++;
  }
  return { lines, n: commits.length, settled };
}

export function checkRevlist(note, ctx, min, runEnv) {
  const lines = [];
  const { command, output } = parseNote(note);
  const want = `git rev-list --count ${ctx.base || UPSTREAM_BASE}..upstream/main`;
  if (command !== want) { lines.push(`BAD-COMMAND recorded "${command}", expected "${want}"`); return { lines, n: 0 }; }
  if (output === null) { lines.push('NO-OUTPUT the note has no "Output: <n>" line'); return { lines, n: 0 }; }
  let now;
  try { now = Number(runGit(['rev-list', '--count', `${ctx.base || UPSTREAM_BASE}..upstream/main`], { ...ctx, env: runEnv || process.env }).trim()); } catch (e) { lines.push(`NO-REFS ${e.message}`); return { lines, n: 0 }; }
  if (Number(output) !== now) lines.push(`RERUN-DIFFERS recorded ${output}, now ${now}`);
  if (now < min) lines.push(`BELOW-FLOOR ${now} < ${min}`);
  return { lines, n: now };
}

export function testsUnchanged(reviewNote, ctx = {}) {
  const lines = [];
  const m = /^Reviewed commit:\s*([0-9a-f]{7,40})/m.exec(norm(reviewNote));
  if (!m) return { lines: ['NO-COMMIT the review note names no "Reviewed commit:"'], n: 0 };
  const cwd = ctx.cwd || repoRoot;
  const dir = ctx.testDir || 'forge/src/test';
  const files = runGit(['ls-tree', '-r', '--name-only', m[1], '--', dir], { cwd }).split('\n').filter(Boolean);
  let n = 0;
  for (const f of files) {
    const then = execFileSync('git', ['cat-file', 'blob', `${m[1]}:${f}`], { cwd, maxBuffer: 1 << 28 });
    const p = path.join(cwd, f);
    if (!fs.existsSync(p)) lines.push(`REMOVED ${f}`);
    else if (!fs.readFileSync(p).equals(then)) lines.push(`EDITED ${f}`);
    else n++;
  }
  const had = new Set(files);
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const rel = path.relative(cwd, p).split(path.sep).join('/');
        if (!had.has(rel) && !/\/test\/upstreamfix\//.test(rel) && rel.endsWith('.java')) lines.push(`NEW-OUTSIDE-UPSTREAMFIX ${rel}`);
      }
    }
  };
  walk(path.join(cwd, dir));
  return { lines, n };
}

// ---- synthetic repository for the controls ---------------------------------------------------------------------------------
function synthRepo() {
  const root = tmpDir('t6-uf');
  const g = (...a) => runGit(a, { cwd: root });
  g('init', '-q', '-b', 'base');
  g('config', 'user.email', 't6@example.invalid'); g('config', 'user.name', 't6'); g('config', 'commit.gpgsign', 'false');
  fs.mkdirSync(path.join(root, 'forge/src/test/java/x'), { recursive: true });
  fs.writeFileSync(path.join(root, 'forge/src/test/java/x/OldTest.java'), 'class OldTest { @GameTest(template="a") public void oldOne() {} }\n');
  g('add', '-A'); g('commit', '-q', '-m', 'base');
  const base = g('rev-parse', 'HEAD').trim();
  const shas = [];
  for (const [i, ref] of [[1, 'upstream/main'], [2, 'upstream/main'], [3, 'upstream/dev/v2']]) {
    g('checkout', '-q', '-B', `tmp${i}`, i === 2 ? 'tmp1' : base);
    fs.writeFileSync(path.join(root, `f${i}.txt`), `${i}\n`);
    g('add', '-A'); g('commit', '-q', '-m', `c${i}`);
    shas.push(g('rev-parse', 'HEAD').trim());
    g('update-ref', `refs/remotes/${ref}`, shas[shas.length - 1]);
  }
  g('checkout', '-q', '-B', 'work', base);
  return { root, base, shas };
}

function noteFor(base, shas, extra = '') {
  const rows = shas.map((s, i) => `| ${s.slice(0, 10)} | ${i === 0 ? 'already-present' : 'not-relevant'} | ${i === 0 ? s.slice(0, 7) + ' file f1' : 'documentation only, nothing to port'} |`);
  return `Command: git rev-list --count ${base}..upstream/main\nOutput: 2\n\n| sha | class | detail |\n|---|---|---|\n${rows.join('\n')}\n${extra}`;
}

export function plantNote(note, ctx) {
  const rows = parseNote(note).rows;
  if (rows.length < 2) throw new Error('the note needs at least two rows to plant on');
  const dropped = norm(note).split('\n').filter((l) => !l.startsWith(`| ${rows[0].sha}`)).join('\n');
  const a = check(dropped, ctx, { min: 0 });
  const swapped = norm(note).split('\n').map((l) => (l.startsWith(`| ${rows[1].sha}`) ? `| ${rows[1].sha} | taken | test: no_such_game_test_planted |` : l)).join('\n');
  const b = check(swapped, ctx, { min: 0 });
  return [a.lines.some((l) => l.startsWith('UNCLASSIFIED')), b.lines.some((l) => l.startsWith('BAD-ROW'))];
}

export function controlCases() {
  const { root, base, shas } = synthRepo();
  try {
    const ctx = { cwd: root, base, testRoot: path.join(root, 'forge/src/test/java') };
    const note = noteFor(base, shas);
    const clean = check(note, ctx, { min: 3, require: [shas[0].slice(0, 7)] });
    const cases = [];
    const drop = norm(note).split('\n').filter((l) => !l.startsWith(`| ${shas[1].slice(0, 10)}`)).join('\n');
    cases.push(['an unclassified upstream commit', clean.lines.length === 0 && check(drop, ctx, { min: 3 }).lines.some((l) => l.startsWith('UNCLASSIFIED'))]);
    const noNamed = check(note, ctx, { min: 3, require: ['0000000000000000000000000000000000000000'] });
    const unsettled = check(note, ctx, { min: 3, require: [shas[1].slice(0, 7)] });
    // a repository with no upstream/main ref fails closed (folded into this case: G2 counts exactly eleven)
    const bare = tmpDir('t6-uf-bare');
    let noRefs = false;
    try {
      runGit(['init', '-q'], { cwd: bare });
      noRefs = check(note, { ...ctx, cwd: bare }, { min: 0 }).lines.some((l) => l.startsWith('NO-REFS'));
    } finally { rmDir(bare); }
    cases.push(['a missing named upstream SHA', noNamed.lines.some((l) => l.startsWith('NAMED-MISSING')) && unsettled.lines.some((l) => l.startsWith('NAMED-UNSETTLED')) && noRefs]);
    const review = `Reviewed commit: ${runGit(['rev-parse', 'HEAD'], { cwd: root }).trim()}\n`;
    const okTests = testsUnchanged(review, { cwd: root });
    fs.appendFileSync(path.join(root, 'forge/src/test/java/x/OldTest.java'), '// edited\n');
    const badTests = testsUnchanged(review, { cwd: root });
    cases.push(['an edited existing test file', okTests.lines.length === 0 && badTests.lines.some((l) => l.startsWith('EDITED'))]);
    return cases;
  } finally { rmDir(root); }
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['check', 'check-revlist', 'min-commits', 'require', 'tests-unchanged', 'plant']);
  const min = a.vals['min-commits'] ? Number(a.vals['min-commits']) : 0;
  const readNote = (p) => fs.readFileSync(path.resolve(repoRoot, p), 'utf8');
  if (a.flags.has('control')) return reportControl('upstream-fixes', controlCases());
  if (a.vals['tests-unchanged']) {
    const r = testsUnchanged(readNote(a.vals['tests-unchanged']));
    return emit(r.lines, r.lines.length === 0, `TESTS UNCHANGED ${r.n} files`, 'TESTS');
  }
  if (a.vals['check-revlist']) {
    const note = readNote(a.vals['check-revlist']);
    if ('plant' in a.vals) {
      // (1) a stub git whose rev-list --count prints 107, with a note recording 107: only the floor can fail
      // (2) a note recording another range
      const stubDir = tmpDir('t6-stubgit');
      try {
        const realGit = execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split('\n')[0].trim();
        const stubJs = path.join(stubDir, 'stub.mjs');
        fs.writeFileSync(stubJs, `import { spawnSync } from 'node:child_process';\nconst a = process.argv.slice(2);\nif (a[0] === 'rev-list' && a[1] === '--count') { console.log('107'); process.exit(0); }\nconst r = spawnSync(${JSON.stringify(realGit)}, a, { stdio: 'inherit' });\nprocess.exit(r.status ?? 1);\n`);
        if (process.platform === 'win32') fs.writeFileSync(path.join(stubDir, 'git.cmd'), `@echo off\r\n"${process.execPath}" "${stubJs}" %*\r\n`);
        else { fs.writeFileSync(path.join(stubDir, 'git'), `#!/bin/sh\nexec "${process.execPath}" "${stubJs}" "$@"\n`); fs.chmodSync(path.join(stubDir, 'git'), 0o755); }
        const env = { ...process.env };
        const pk = Object.keys(env).find((k) => k.toLowerCase() === 'path') || 'PATH';
        env[pk] = `${stubDir}${path.delimiter}${env[pk] || ''}`;
        const rec = norm(note).replace(/^Output:.*$/m, 'Output: 107');
        const r1 = checkRevlist(rec, {}, 108, env);
        const ok1 = r1.lines.length === 1 && r1.lines[0].startsWith('BELOW-FLOOR');
        const other = norm(note).replace(/\.\.upstream\/main/, '..upstream/dev/v2');
        const r2 = checkRevlist(other, {}, 108);
        const ok2 = r2.lines.some((l) => l.startsWith('BAD-COMMAND'));
        const n = Number(ok1) + Number(ok2);
        console.log(n === 2 ? 'PLANTED CAUGHT 2/2' : `PLANTED MISSED ${n}/2`);
        return n === 2 ? 0 : 1;
      } finally { rmDir(stubDir); }
    }
    const r = checkRevlist(note, {}, min);
    return emit(r.lines, r.lines.length === 0, `REVLIST OK ${r.n} >= ${min}`, 'REVLIST');
  }
  if (a.vals.check) {
    const r = check(readNote(a.vals.check), {}, { min, require: (a.vals.require || '').split(',').filter(Boolean) });
    const req = (a.vals.require || '').split(',').filter(Boolean).length;
    return emit(r.lines, r.lines.length === 0 && r.settled === req, `UPSTREAM FIXES OK ${r.n} commits, ${r.settled}/${req} named settled`, 'UPSTREAM FIXES');
  }
  if (a.vals.plant) {
    try {
      const [x, y] = plantNote(readNote(a.vals.plant), {});
      const n = Number(x) + Number(y);
      console.log(n === 2 ? 'PLANTED CAUGHT 2/2' : `PLANTED MISSED ${n}/2`);
      return n === 2 ? 0 : 1;
    } catch (e) { console.log(`PLANT ERROR ${e.message}`); return 1; }
  }
  console.log('usage: --check <note> | --check-revlist <note> [--plant] | --tests-unchanged <review note> | --plant <note> | --control');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
void os;
