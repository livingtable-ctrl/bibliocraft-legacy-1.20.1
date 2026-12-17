// Every Gradle run of this repository goes through this script (plan section 6, R8, R10).
//   node tools/run-gradle.mjs --task T<n> [--chat <text>] [--peak-mb N] [--clear-modpack-env] [--quiet] <gradle args...>
//   --quiet: Gradle's own output goes ONLY to the log file; stdout carries run-gradle's own lines (and a refusal or watchdog message on stderr). A tolerated-errors compile
//   prints thousands of javac errors, which the gate checker cuts off at 1 MiB. The exit code is the same with and without it.
//   node tools/run-gradle.mjs --control            planted-fault control for the claim and RAM refusals
//   node tools/run-gradle.mjs --control-release    planted-fault control for the release-build helpers
// It refuses to start unless coordination/gradle-claim.md names this chat and free RAM allows the job, runs the
// build under a watchdog that kills only its own process tree below the floor, writes the full output to
// build/logs/<task>-<gradle task name>.log and reports the peak.
// SEAM_CLAIMS_DIR (claim folder, default ../../../coordination) is a real setting (worktrees). SEAM_FREE_MB (free RAM) and SEAM_GRADLE_CMD (the Gradle
// command) are test overrides, honoured only when --test-overrides is given (the controls do).
// Accepted by design: the log writer keeps the unterminated tail of each stream in memory until its next newline. Gradle ends its lines with a newline when its output is not a terminal,
// and the buffer is bounded by one run's output, so it cannot grow without limit in practice (review round 3, I2).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const MODPACK_ENV = 'ORG_GRADLE_PROJECT_bibliocraft.modpack';
const FLOOR_MB = 2048;
const HEADROOM_MB = 2560; // 2.5 GB, RAM rule R10
const DEFAULT_ESTIMATE_MB = 4096;

function claimsDir(env = process.env) {
  return env.SEAM_CLAIMS_DIR ? path.resolve(env.SEAM_CLAIMS_DIR) : path.resolve(repoRoot, '../../../coordination');
}

export function freeMb(env = process.env) {
  if (env.SEAM_FREE_MB) return Number(env.SEAM_FREE_MB);
  if (process.platform === 'win32') {
    const r = spawnSync('powershell', ['-NoProfile', '-Command',
      "(Get-Counter '\\Memory\\Available MBytes').CounterSamples[0].CookedValue"], { encoding: 'utf8' });
    const v = Number((r.stdout || '').trim().replace(',', '.'));
    if (Number.isFinite(v) && v > 0) return Math.round(v);
  }
  return Math.round(os.freemem() / 1048576);
}

// Returns {ok, reason}. The claim file's single current line names the holder after "GRADLE: HELD by".
export function checkClaim(chat, dir, file = 'gradle-claim.md', label = 'GRADLE') {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, file), 'utf8');
  } catch (e) {
    return { ok: false, reason: `claim file unreadable: ${e.code || e.message}` };
  }
  const line = text.split(/\r?\n/).find((l) => l.startsWith(`**${label}:`));
  if (!line) return { ok: false, reason: `claim file ${file} has no "**${label}:" line` };
  const held = new RegExp(`^\\*\\*${label}: HELD by ([^(]*?)\\s*\\(([^)]*)\\)`).exec(line);
  if (!held) return { ok: false, reason: `claim line is not a grant: ${line.slice(0, 80)}` };
  if (held[1].trim() === chat || held[2].trim() === chat) return { ok: true, reason: 'claim names this chat' };
  return { ok: false, reason: `claim names another chat: ${held[1].trim()}` };
}

// R10: an unmeasured job counts as its estimate x 1.5; --peak-mb says the number is a measured peak.
export function checkRam(mb, env = process.env, measured = false) {
  const free = freeMb(env);
  const estimateMb = measured ? mb : Math.round(mb * 1.5);
  const need = estimateMb + HEADROOM_MB;
  return free >= need
    ? { ok: true, reason: `free ${free} MB >= ${need} MB` }
    : { ok: false, reason: `free RAM ${free} MB < needed ${need} MB (${measured ? 'measured peak' : 'estimate x 1.5'} ${estimateMb} + 2560)` };
}

const VALUE_OPTIONS = new Set(['-x', '--exclude-task', '--configuration', '-p', '--project-dir', '-b', '--build-file', '-c', '--settings-file', '-I', '--init-script', '--tests', '--console', '--max-workers', '-g', '--gradle-user-home', '--warning-mode', '--priority', '--include-build', '--project-cache-dir', '--dependency-verification', '-F', '-M', '-P', '-D', '--project-prop', '--system-prop', '--configuration-cache-problems', '--write-verification-metadata', '--update-locks']);
export function gradleTaskName(args) {
  let first = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('-')) { if (VALUE_OPTIONS.has(args[i])) i++; continue; }
    first = args[i];
    break;
  }
  if (!first) return 'default';
  return first.split(':').filter(Boolean).pop() || 'default';
}

// the environment a run sees: the free-RAM and Gradle-command test overrides are dropped unless --test-overrides is given; SEAM_CLAIMS_DIR is a real setting
export function filterEnv(env, testOverrides) {
  const out = { ...env };
  if (!testOverrides) for (const k of Object.keys(out)) if (['SEAM_FREE_MB', 'SEAM_GRADLE_CMD'].includes(k.toUpperCase())) delete out[k];
  return out;
}
// the state of a working tree: git status --porcelain, the sha of the diff and the sha of the bytes of every untracked file
export function treeSnapshot(dir) {
  const g = (a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout || '';
  const untracked = g(['ls-files', '-o', '--exclude-standard', '-z']).split('\0').filter(Boolean).sort();
  const h = createHash('sha256');
  for (const u of untracked) { h.update(u + '\0'); try { h.update(fs.readFileSync(path.join(dir, u))); } catch { h.update('?'); } }
  return g(['status', '--porcelain']) + '\0' + createHash('sha256').update(g(['diff'])).digest('hex') + '\0' + h.digest('hex');
}
function treeSnapshotControl() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-tree-'));
  try {
    const git = (...a) => spawnSync('git', ['-c', 'user.name=c', '-c', 'user.email=c@c', '-c', 'core.autocrlf=false', ...a], { cwd: d, encoding: 'utf8' });
    git('init', '-q');
    fs.writeFileSync(path.join(d, 'README.md'), 'readme\n');
    git('add', 'README.md');
    git('commit', '-q', '-m', 'x');
    fs.writeFileSync(path.join(d, 'old.txt'), 'old\n'); // an untracked file that already exists
    const base = treeSnapshot(d);
    const same = treeSnapshot(d) === base;
    fs.writeFileSync(path.join(d, 'new.txt'), 'x');
    const newFile = treeSnapshot(d) !== base;
    fs.rmSync(path.join(d, 'new.txt'));
    fs.writeFileSync(path.join(d, 'old.txt'), 'changed\n');
    const oldFile = treeSnapshot(d) !== base;
    fs.writeFileSync(path.join(d, 'old.txt'), 'old\n');
    fs.appendFileSync(path.join(d, 'README.md'), 'planted\n');
    const readme = treeSnapshot(d) !== base;
    return same && newFile && oldFile && readme;
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
export const COMPILE_ERRORS_ENV = 'BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED';
export function childEnv(base, clearModpackEnv, compileErrorsExpected = false) {
  const env = { ...base };
  // only --allow-fail sets it, never the caller's environment; Windows environment names are case-insensitive, so every spelling goes
  for (const k of Object.keys(env)) if (k.toUpperCase() === COMPILE_ERRORS_ENV.toUpperCase()) delete env[k];
  if (compileErrorsExpected) env[COMPILE_ERRORS_ENV] = '1';
  if (clearModpackEnv) for (const k of Object.keys(env)) if (k.toUpperCase() === MODPACK_ENV.toUpperCase()) delete env[k];
  return env;
}

function treeRssMb(rootPid) {
  if (process.platform !== 'win32') return 0;
  const r = spawnSync('powershell', ['-NoProfile', '-Command',
    'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId),$($_.ParentProcessId),$($_.WorkingSetSize)" }'],
  { encoding: 'utf8' });
  const rows = (r.stdout || '').trim().split(/\r?\n/).map((l) => l.split(',').map(Number)).filter((a) => a.length === 3);
  const kids = new Map();
  for (const [pid, ppid, ws] of rows) {
    if (!kids.has(ppid)) kids.set(ppid, []);
    kids.get(ppid).push([pid, ws]);
  }
  let total = 0;
  const seen = new Set([rootPid]);
  const stack = [rootPid];
  while (stack.length) {
    const p = stack.pop();
    for (const [pid, ws] of kids.get(p) || []) {
      if (!seen.has(pid)) { seen.add(pid); total += ws; stack.push(pid); }
    }
  }
  return Math.round(total / 1048576);
}

function killTree(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F']);
  else try { process.kill(-pid, 'SIGKILL'); } catch { /* gone */ }
}

async function run(opts) {
  const { task, chat, peakMb, peakMeasured, clearModpackEnv, gradleArgs, env, allowFail, claim: extraClaim, quiet } = opts;
  // a log of an earlier run must never be read as this run's, also when this run is refused below (claim, RAM)
  const logFile = path.join(repoRoot, 'build', 'logs', `${task}-${gradleTaskName(gradleArgs)}.log`);
  fs.rmSync(logFile, { force: true });
  const claim = checkClaim(chat, claimsDir(env));
  if (!claim.ok) { console.error(`REFUSED: ${claim.reason}`); return 3; }
  if (extraClaim === 'dev-client') {
    const dc = checkClaim(chat, claimsDir(env), 'dev-client-claim.md', 'DEV CLIENT');
    if (!dc.ok) { console.error(`REFUSED: ${dc.reason}`); return 3; }
  } else if (extraClaim) { console.error(`REFUSED: unknown --claim ${extraClaim}`); return 2; }
  const ram = checkRam(peakMb, env, peakMeasured);
  if (!ram.ok) { console.error(`REFUSED: ${ram.reason}`); return 4; }
  const logDir = path.join(repoRoot, 'build', 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const log = fs.createWriteStream(logFile);
  const cmd = env.SEAM_GRADLE_CMD || (process.platform === 'win32' ? path.join(repoRoot, 'gradlew.bat') : path.join(repoRoot, 'gradlew'));
  const quote = (a) => (/[\s"&|<>^]/.test(a) ? '"' + a.replace(/"/g, '""') + '"' : a);
  const finalArgs = gradleArgs;
  const winArgs = ['/d', '/s', '/c', '"' + [cmd, ...finalArgs].map((a, i) => (i === 0 ? '"' + a + '"' : quote(a))).join(' ') + '"'];
  const child = process.platform === 'win32'
    ? spawn('cmd.exe', winArgs, { cwd: repoRoot, env: childEnv(env, clearModpackEnv, !!allowFail), windowsVerbatimArguments: true })
    : spawn(cmd, finalArgs, { cwd: repoRoot, env: childEnv(env, clearModpackEnv, !!allowFail), detached: true });
  let peak = 0;
  let killed = false;
  const watch = setInterval(() => {
    peak = Math.max(peak, treeRssMb(child.pid));
    if (freeMb(env) < FLOOR_MB) {
      killed = true;
      console.error(`WATCHDOG: free RAM below ${FLOOR_MB} MB, killing own process tree ${child.pid}`);
      killTree(child.pid);
    }
  }, 5000);
  // The log gets whole lines only, one stream at a time: a partial stderr line (javac's caret line) must never be glued onto the next
  // "> Task ..." line of stdout, because owned-errors reads the task label at the start of a line.
  const outLines = lineWriter(log);
  const errLines = lineWriter(log);
  child.stdout.on('data', (d) => {
    if (!quiet) process.stdout.write(d); // cond:quiet-out
    outLines.data(d);
  });
  child.stderr.on('data', (d) => {
    if (!quiet) process.stderr.write(d); // cond:quiet-err
    errLines.data(d);
  });
  const code = await new Promise((resolve) => child.on('close', resolve));
  outLines.end();
  errLines.end();
  clearInterval(watch);
  peak = Math.max(peak, 0);
  await new Promise((resolve) => log.end(resolve)); // every queued write must reach the file before the process exits
  console.log(`run-gradle: exit ${code}${killed ? ' (killed by watchdog)' : ''}, peak process-tree RSS ${peak} MB, log ${path.relative(repoRoot, logFile)}`);
  if (killed) return 5;
  if (allowFail && code !== null) return 0; // --allow-fail: a Gradle failure (such as javac errors) is the expected result; refusals and a watchdog kill still fail
  return code ?? 1; // a child ended by a signal has no exit code: that is a failure
}

// buffers one stream and writes only complete lines to the sink; end() writes a last unterminated line with a newline
// (raw bytes: a newline byte never occurs inside a UTF-8 or single-byte code page character, so nothing is decoded or changed)
function lineWriter(sink) {
  let rest = Buffer.alloc(0);
  return {
    data(d) {
      rest = Buffer.concat([rest, d]);
      const i = rest.lastIndexOf(10);
      if (i >= 0) { sink.write(rest.subarray(0, i + 1)); rest = rest.subarray(i + 1); } // cond:whole-lines
    },
    end() {
      if (rest.length) sink.write(Buffer.concat([rest, Buffer.from('\n')])); // cond:flush-tail
      rest = Buffer.alloc(0);
    },
  };
}

function parse(argv) {
  const o = { task: null, chat: null, peakMb: DEFAULT_ESTIMATE_MB, peakMeasured: false, clearModpackEnv: false, allowFail: false, quiet: false, claim: null, gradleArgs: [], mode: 'run' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--task') o.task = argv[++i];
    else if (a === '--chat') o.chat = argv[++i];
    else if (a === '--peak-mb') { o.peakMb = Number(argv[++i]); o.peakMeasured = true; }
    else if (a === '--allow-fail') o.allowFail = true;
    else if (a === '--quiet') o.quiet = true;
    else if (a === '--claim') o.claim = argv[++i];
    else if (a === '--clear-modpack-env') o.clearModpackEnv = true;
    else if (a === '--test-overrides') o.testOverrides = true;
    else if (a === '--control') o.mode = 'control';
    else if (a === '--control-release') o.mode = 'control-release';
    else o.gradleArgs.push(a);
  }
  return o;
}

// ---- planted-fault controls ----
function mkTemp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }
function writeClaim(dir, line) { fs.writeFileSync(path.join(dir, 'gradle-claim.md'), `# claim\n\n${line}\n`); }
const HELD = (name, id) => `**GRADLE: HELD by ${name} (${id}) from 2026-01-01 00:00, granted by Coordinator X**: test`;

// the refusals are exercised through the real command line with a stub Gradle: a refusal must exit 3 or 4 and the stub must not run
function stubGradle(dir) {
  const stub = path.join(dir, process.platform === 'win32' ? 'stub-gradle.cmd' : 'stub-gradle.sh');
  if (process.platform === 'win32') fs.writeFileSync(stub, '@echo off\r\necho STUB-RAN\r\necho STUB-ERR 1>&2\r\n');
  else { fs.writeFileSync(stub, '#!/bin/sh\necho STUB-RAN\necho STUB-ERR >&2\n'); fs.chmodSync(stub, 0o755); }
  return stub;
}
function cliRun(stub, claims, freeMb, extra = [], chat = 'Bibliocraft T1', overrides = true) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--task', 'TCTL', '--chat', chat, ...(overrides ? ['--test-overrides'] : []), ...extra, ':forge:build'], {
    encoding: 'utf8',
    env: { ...process.env, SEAM_CLAIMS_DIR: claims, SEAM_GRADLE_CMD: stub, SEAM_FREE_MB: String(freeMb) },
  });
  return { status: r.status, text: (r.stdout || '') + (r.stderr || '') };
}

function controlClaimRam() {
  const dir = mkTemp('rg-claim-');
  const claims = path.join(dir, 'claims');
  fs.mkdirSync(claims);
  const stub = stubGradle(dir);
  const logPath = path.join(repoRoot, 'build', 'logs', 'TCTL-build.log');
  let pass = 0;
  const results = [];
  const rec = (name, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (ok) pass++; };
  try {
    writeClaim(claims, HELD('Other Chat', 'local_other'));
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.writeFileSync(logPath, 'STALE LOG OF AN EARLIER RUN\n');
    const other = cliRun(stub, claims, 30000);
    const refusedLeavesNoStale = !fs.existsSync(logPath);
    const all = { SEAM_CLAIMS_DIR: 'c', SEAM_FREE_MB: '1', SEAM_GRADLE_CMD: 'x', KEEP: 'y' };
    const dropped = Object.keys(filterEnv(all, false)).sort().join(',');
    // the call site: a copy of this script in a temp tree whose default gradlew is a stub, run WITHOUT --test-overrides, must start the default stub and never the SEAM_GRADLE_CMD one
    const tree = path.join(dir, 'tree');
    fs.mkdirSync(path.join(tree, 'tools'), { recursive: true });
    fs.copyFileSync(fileURLToPath(import.meta.url), path.join(tree, 'tools', 'run-gradle.mjs'));
    const defaultStub = path.join(tree, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
    if (process.platform === 'win32') fs.writeFileSync(defaultStub, '@echo off\r\necho DEFAULT-STUB-RAN\r\n');
    else { fs.writeFileSync(defaultStub, '#!/bin/sh\necho DEFAULT-STUB-RAN\n'); fs.chmodSync(defaultStub, 0o755); }
    writeClaim(claims, HELD('Bibliocraft T1', 'local_me'));
    const site = spawnSync(process.execPath, [path.join(tree, 'tools', 'run-gradle.mjs'), '--task', 'TCTL', '--chat', 'Bibliocraft T1', '--peak-mb', '1', ':forge:build'], { encoding: 'utf8', env: { ...process.env, SEAM_CLAIMS_DIR: claims, SEAM_GRADLE_CMD: stub, SEAM_FREE_MB: '30000' } });
    const siteOut = (site.stdout || '') + (site.stderr || '');
    const siteOk = siteOut.includes('DEFAULT-STUB-RAN') && !/(^|\n)STUB-RAN/.test(siteOut);
    writeClaim(claims, HELD('Other Chat', 'local_other'));
    const envFilterOk = siteOk && dropped === 'KEEP,SEAM_CLAIMS_DIR' && Object.keys(filterEnv(all, true)).length === 4;
    rec('refuses (exit 3, Gradle never started) when the claim names another chat, and a stale log of the same name is removed, and the free-RAM and Gradle-command test overrides are dropped without --test-overrides while the claims folder setting stays', other.status === 3 && !other.text.includes('STUB-RAN') && refusedLeavesNoStale && envFilterOk);
    writeClaim(claims, HELD('Bibliocraft T1', 'local_me'));
    const low = cliRun(stub, claims, Math.round(DEFAULT_ESTIMATE_MB * 1.5) + 2560 - 1); // passes the old x1 rule, refused by R10 x1.5
    rec('refuses (exit 4, Gradle never started) when free RAM is below the threshold', low.status === 4 && !low.text.includes('STUB-RAN'));
    const unreadable = cliRun(stub, path.join(dir, 'missing'), 30000);
    rec('refuses (exit 3, Gradle never started) when the claim file is unreadable', unreadable.status === 3 && !unreadable.text.includes('STUB-RAN'));
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.writeFileSync(logPath, 'STALE LOG OF AN EARLIER RUN\n');
    const own = cliRun(stub, claims, 30000);
    const staleGone = fs.existsSync(logPath) && !fs.readFileSync(logPath, 'utf8').includes('STALE LOG');
    // the log name follows the Gradle task, also after an option that takes a value (Gradle's own deprecation hint adds --warning-mode all)
    const names = [['--warning-mode', 'all', ':forge:compileJava'], ['--priority', 'low', ':forge:runClient'], ['--include-build', '../x', ':forge:build'], ['--project-cache-dir', 'c', ':forge:build'], ['--dependency-verification', 'off', ':forge:build'], ['--console', 'plain', ':forge:build'], ['-F', 'lenient', ':forge:build'], ['-P', 'x=y', ':forge:build'], ['-D', 'a=b', ':forge:build'], ['--update-locks', 'g:a', ':forge:build']].map((a) => gradleTaskName(a));
    rec('starts when its own chat holds the claim and RAM is enough, a log of an earlier run is replaced (never read as this run\'s), and the log name is the Gradle task also after --warning-mode, --priority, --include-build, --project-cache-dir, --dependency-verification and --console', own.status === 0 && own.text.includes('STUB-RAN') && staleGone && names.join(',') === 'compileJava,runClient,build,build,build,build,build,build,build,build');
    // --quiet: Gradle's stdout and stderr go only to the log, run-gradle's own summary line stays on stdout, the exit code is the same; without it the output is echoed
    const loud = cliRun(stub, claims, 30000);
    const quiet = cliRun(stub, claims, 30000, ['--quiet']);
    const quietLog = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
    rec('--quiet keeps Gradle\'s stdout and stderr out of run-gradle\'s own output while the log file still holds both, the summary line `run-gradle: exit 0, peak ..., log ...` is printed and the exit code is unchanged; without it the output is echoed', loud.text.includes('STUB-RAN') && loud.text.includes('STUB-ERR') && quiet.status === loud.status && !quiet.text.includes('STUB-RAN') && !quiet.text.includes('STUB-ERR') && /run-gradle: exit 0, peak process-tree RSS \d+ MB, log /.test(quiet.text) && quietLog.includes('STUB-RAN') && quietLog.includes('STUB-ERR'));
    // whole lines in the log: a stub writes a partial stderr line, then (a later chunk) a stdout "> Task" line, then the rest of the stderr line;
    // the label must start its own line and the partial line must come out joined, never split by the other stream
    const js = path.join(dir, 'chunky.cjs');
    // the stub polls the log (every 50 ms, up to 10 s): SAW-LABEL is printed only if the label line is already in the log, so lines must reach it as they arrive;
    // ' rest' follows only once SAW-LABEL is in the log, and TAIL (no newline) goes last, so the flush at close is tested too
    fs.writeFileSync(js, [
      "const fs=require('fs');const LOG=" + JSON.stringify(logPath) + ";",
      "const has=(t)=>{try{return fs.readFileSync(LOG,'utf8').includes(t)}catch(e){return false}};",
      "const waitFor=(t,cb,n=200)=>{if(has(t)||n<=0)return cb();setTimeout(()=>waitFor(t,cb,n-1),50)};",
      "process.stderr.write('error: partial');",
      "setTimeout(()=>{process.stdout.write('> Task :forge:compileJava\\n');",
      "waitFor('> Task :forge:compileJava\\n',()=>{if(has('> Task :forge:compileJava\\n'))process.stdout.write('SAW-LABEL\\n');",
      "waitFor('SAW-LABEL\\n',()=>{process.stderr.write(' rest\\n');setTimeout(()=>process.stdout.write('TAIL'),200);});});},300);",
    ].join(''));
    const chunky = path.join(dir, process.platform === 'win32' ? 'chunky-gradle.cmd' : 'chunky-gradle.sh');
    if (process.platform === 'win32') fs.writeFileSync(chunky, `@echo off\r\n"${process.execPath}" "${js}"\r\n`);
    else { fs.writeFileSync(chunky, `#!/bin/sh\n"${process.execPath}" "${js}"\n`); fs.chmodSync(chunky, 0o755); }
    cliRun(chunky, claims, 30000);
    const chunkyLog = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').replace(/\r\n/g, '\n') : '';
    rec('the log holds whole lines only: a partial stderr line followed by a stdout "> Task" line leaves the label at the start of its own line and the stderr line unbroken', chunkyLog === '> Task :forge:compileJava\nSAW-LABEL\nerror: partial rest\nTAIL\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(logPath, { force: true }); }
  for (const r of results) console.log(r);
  console.log(pass === 6 ? 'CONTROL OK run-gradle 6/6' : `CONTROL FAILED run-gradle ${pass}/6`);
  return pass === 6 ? 0 : 1;
}

async function controlRelease() {
  const dir = mkTemp('rg-rel-');
  const stub = path.join(dir, process.platform === 'win32' ? 'stub-gradle.cmd' : 'stub-gradle.sh');
  const claims = path.join(dir, 'claims');
  fs.mkdirSync(claims);
  writeClaim(claims, HELD('Bibliocraft T1', 'local_me'));
  if (process.platform === 'win32') fs.writeFileSync(stub, '@echo off\r\necho STUB-ENV[%ORG_GRADLE_PROJECT_bibliocraft.modpack%] CE[%BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED%] KEEP[%BIBLIOCRAFT_KEEP_ME%]\r\n');
  else { fs.writeFileSync(stub, '#!/bin/sh\necho "STUB-ENV[$(printenv ORG_GRADLE_PROJECT_bibliocraft.modpack)] CE[$(printenv BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED)] KEEP[$(printenv BIBLIOCRAFT_KEEP_ME)]"\n'); fs.chmodSync(stub, 0o755); }
  // on Windows the caller's variable names are written in lower case (environment names are case-insensitive there; Java's getenv ignores the case too)
  const caseOf = (n) => (process.platform === 'win32' ? n.toLowerCase() : n);
  const results = [];
  let pass = 0;
  const rec = (name, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (ok) pass++; };
  const runStub = (extra) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--task', 'TCTL', '--chat', 'Bibliocraft T1', '--test-overrides', ...extra, ':forge:build'], {
      encoding: 'utf8',
      env: { ...process.env, [caseOf(MODPACK_ENV)]: 'true', [caseOf(COMPILE_ERRORS_ENV)]: '1', BIBLIOCRAFT_KEEP_ME: 'yes', SEAM_CLAIMS_DIR: claims, SEAM_GRADLE_CMD: stub, SEAM_FREE_MB: '30000' },
    });
    return r.stdout + r.stderr;
  };
  const logPath = path.join(repoRoot, 'build', 'logs', 'TCTL-build.log');
  // the working tree of the real repository is only READ here: git status --porcelain, the diff and the bytes of every untracked file
  const snapshot = () => treeSnapshot(repoRoot);
  const filesBefore = snapshot();
  // the detector itself, planted in a temp git repository (no control ever writes a file of the real tree): a new untracked file, a write into an existing untracked file and a write to a tracked file each change the snapshot
  const plantedChange = treeSnapshotControl();
  try {
    const without = runStub([]);
    rec('the variable reaches the stub without --clear-modpack-env, and a compile-errors variable set by the caller does not (only --allow-fail sets it)', without.includes('STUB-ENV[true]') && without.includes('CE[]') && runStub(['--allow-fail']).includes('CE[1]'));
    const withFlag = runStub(['--clear-modpack-env']);
    // --clear-modpack-env removes only that variable (an unrelated one survives) and writes no file outside build/logs (the repo files are unchanged)
    rec('the variable does not reach the stub with --clear-modpack-env, an unrelated variable does, and the working tree is unchanged (status, diff and the bytes of untracked files; the detector is planted in a temp git repository)', withFlag.includes('STUB-ENV[]') && !withFlag.includes('STUB-ENV[true]') && withFlag.includes('KEEP[yes]') && filesBefore === snapshot() && plantedChange);
    rec('the log file appears at build/logs/<task>-<gradle task>.log', fs.existsSync(logPath) && fs.readFileSync(logPath, 'utf8').includes('STUB-ENV'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(logPath, { force: true });
  }
  for (const r of results) console.log(r);
  console.log(pass === 3 ? 'CONTROL OK run-gradle release 3/3' : `CONTROL FAILED run-gradle release ${pass}/3`);
  return pass === 3 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = parse(process.argv.slice(2));
  let code;
  if (o.mode === 'control') code = controlClaimRam();
  else if (o.mode === 'control-release') code = await controlRelease();
  else {
    if (!o.task) { console.error('usage: node tools/run-gradle.mjs --task T<n> [--chat <name>] <gradle args>'); process.exit(2); }
    // SEAM_FREE_MB and SEAM_GRADLE_CMD are test overrides, honoured only with --test-overrides (the controls pass it); SEAM_CLAIMS_DIR is a real setting
    const env = filterEnv(process.env, !!o.testOverrides);
    code = await run({ ...o, chat: o.chat || `Bibliocraft ${o.task}`, env });
  }
  process.exit(code);
}
