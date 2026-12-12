// Every Gradle run of this repository goes through this script (plan section 6, R8, R10).
//   node tools/run-gradle.mjs --task T<n> [--chat <text>] [--peak-mb N] [--clear-modpack-env] <gradle args...>
//   node tools/run-gradle.mjs --control            planted-fault control for the claim and RAM refusals
//   node tools/run-gradle.mjs --control-release    planted-fault control for the release-build helpers
// It refuses to start unless coordination/gradle-claim.md names this chat and free RAM allows the job, runs the
// build under a watchdog that kills only its own process tree below the floor, writes the full output to
// build/logs/<task>-<gradle task name>.log and reports the peak.
// Environment: SEAM_CLAIMS_DIR (claim folder, default ../../../coordination), SEAM_FREE_MB (test override of free RAM),
// SEAM_GRADLE_CMD (test override of the Gradle command).
import { spawn, spawnSync } from 'node:child_process';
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

const VALUE_OPTIONS = new Set(['-x', '--exclude-task', '--configuration', '-p', '--project-dir', '-b', '--build-file', '-c', '--settings-file', '-I', '--init-script', '--tests', '--console', '--max-workers', '-g', '--gradle-user-home']);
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

export const COMPILE_ERRORS_ENV = 'BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED';
export function childEnv(base, clearModpackEnv, compileErrorsExpected = false) {
  const env = { ...base };
  delete env[COMPILE_ERRORS_ENV]; // only --allow-fail sets it, never the caller's environment
  if (compileErrorsExpected) env[COMPILE_ERRORS_ENV] = '1';
  if (clearModpackEnv) delete env[MODPACK_ENV];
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
  const { task, chat, peakMb, peakMeasured, clearModpackEnv, gradleArgs, env, allowFail, claim: extraClaim } = opts;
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
  const logFile = path.join(logDir, `${task}-${gradleTaskName(gradleArgs)}.log`);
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
  child.stdout.on('data', (d) => { process.stdout.write(d); log.write(d); });
  child.stderr.on('data', (d) => { process.stderr.write(d); log.write(d); });
  const code = await new Promise((resolve) => child.on('close', resolve));
  clearInterval(watch);
  peak = Math.max(peak, 0);
  log.end();
  console.log(`run-gradle: exit ${code}${killed ? ' (killed by watchdog)' : ''}, peak process-tree RSS ${peak} MB, log ${path.relative(repoRoot, logFile)}`);
  if (killed) return 5;
  if (allowFail && code !== null) return 0; // --allow-fail: a Gradle failure (such as javac errors) is the expected result; refusals and a watchdog kill still fail
  return code ?? 1; // a child ended by a signal has no exit code: that is a failure
}

function parse(argv) {
  const o = { task: null, chat: null, peakMb: DEFAULT_ESTIMATE_MB, peakMeasured: false, clearModpackEnv: false, allowFail: false, claim: null, gradleArgs: [], mode: 'run' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--task') o.task = argv[++i];
    else if (a === '--chat') o.chat = argv[++i];
    else if (a === '--peak-mb') { o.peakMb = Number(argv[++i]); o.peakMeasured = true; }
    else if (a === '--allow-fail') o.allowFail = true;
    else if (a === '--claim') o.claim = argv[++i];
    else if (a === '--clear-modpack-env') o.clearModpackEnv = true;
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
  if (process.platform === 'win32') fs.writeFileSync(stub, '@echo off\r\necho STUB-RAN\r\n');
  else { fs.writeFileSync(stub, '#!/bin/sh\necho STUB-RAN\n'); fs.chmodSync(stub, 0o755); }
  return stub;
}
function cliRun(stub, claims, freeMb, extra = []) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--task', 'TCTL', '--chat', 'Bibliocraft T1', ...extra, ':forge:build'], {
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
    const other = cliRun(stub, claims, 30000);
    rec('refuses (exit 3, Gradle never started) when the claim names another chat', other.status === 3 && !other.text.includes('STUB-RAN'));
    writeClaim(claims, HELD('Bibliocraft T1', 'local_me'));
    const low = cliRun(stub, claims, Math.round(DEFAULT_ESTIMATE_MB * 1.5) + 2560 - 1); // passes the old x1 rule, refused by R10 x1.5
    rec('refuses (exit 4, Gradle never started) when free RAM is below the threshold', low.status === 4 && !low.text.includes('STUB-RAN'));
    const unreadable = cliRun(stub, path.join(dir, 'missing'), 30000);
    rec('refuses (exit 3, Gradle never started) when the claim file is unreadable', unreadable.status === 3 && !unreadable.text.includes('STUB-RAN'));
    const own = cliRun(stub, claims, 30000);
    rec('starts when its own chat holds the claim and RAM is enough', own.status === 0 && own.text.includes('STUB-RAN'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(logPath, { force: true }); }
  for (const r of results) console.log(r);
  console.log(pass === 4 ? 'CONTROL OK run-gradle 4/4' : `CONTROL FAILED run-gradle ${pass}/4`);
  return pass === 4 ? 0 : 1;
}

async function controlRelease() {
  const dir = mkTemp('rg-rel-');
  const stub = path.join(dir, process.platform === 'win32' ? 'stub-gradle.cmd' : 'stub-gradle.sh');
  const claims = path.join(dir, 'claims');
  fs.mkdirSync(claims);
  writeClaim(claims, HELD('Bibliocraft T1', 'local_me'));
  if (process.platform === 'win32') fs.writeFileSync(stub, '@echo off\r\necho STUB-ENV[%ORG_GRADLE_PROJECT_bibliocraft.modpack%] CE[%BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED%]\r\n');
  else { fs.writeFileSync(stub, '#!/bin/sh\necho "STUB-ENV[$(printenv ORG_GRADLE_PROJECT_bibliocraft.modpack)] CE[$(printenv BIBLIOCRAFT_COMPILE_ERRORS_EXPECTED)]"\n'); fs.chmodSync(stub, 0o755); }
  const results = [];
  let pass = 0;
  const rec = (name, ok) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (ok) pass++; };
  const runStub = (extra) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--task', 'TCTL', '--chat', 'Bibliocraft T1', ...extra, ':forge:build'], {
      encoding: 'utf8',
      env: { ...process.env, [MODPACK_ENV]: 'true', [COMPILE_ERRORS_ENV]: '1', SEAM_CLAIMS_DIR: claims, SEAM_GRADLE_CMD: stub, SEAM_FREE_MB: '30000' },
    });
    return r.stdout + r.stderr;
  };
  const logPath = path.join(repoRoot, 'build', 'logs', 'TCTL-build.log');
  try {
    const without = runStub([]);
    rec('the variable reaches the stub without --clear-modpack-env, and a compile-errors variable set by the caller does not (only --allow-fail sets it)', without.includes('STUB-ENV[true]') && without.includes('CE[]') && runStub(['--allow-fail']).includes('CE[1]'));
    const withFlag = runStub(['--clear-modpack-env']);
    rec('the variable does not reach the stub with --clear-modpack-env', withFlag.includes('STUB-ENV[]') && !withFlag.includes('STUB-ENV[true]'));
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
    code = await run({ ...o, chat: o.chat || `Bibliocraft ${o.task}`, env: process.env });
  }
  process.exit(code);
}
