// T18 G6-G8 judge, written by T1 (a task never writes the checker that judges it).
//   node tools/infra/server-boot.mjs --task T18                  Forge 47.4.x dedicated server boots to "Done", stops, loads no client class
//   node tools/infra/server-boot.mjs --task T18 --neoforge 47.1  a NeoForge 47.1.x server with the Forge jar boots to "Done"
//   node tools/infra/server-boot.mjs --log <file> [--neoforge 47.1]   judge an existing boot log only
//   node tools/infra/server-boot.mjs --control                   planted faults on canned logs (no real server in T1)
// The NeoForge log in --control is a hand-written NeoForge-style log, not a capture. With --task T18 --neoforge 47.1 this script writes
// the masked copy of the real 47.1 boot log to port/reports/integration/neoforge-47.1-boot.log, and the gate's second command judges
// it (`server-boot.mjs --log <that file> --neoforge 47.1`); T18 never edits this checker, and a mismatch on the real log goes to
// the coordinator as an R18 request.
// Real runs need the TEST SERVER claim (coordination/test-server-claim.md) and the owner's Mojang EULA acceptance, given as
// the environment variable MINECRAFT_EULA=true. Only when the owner has set it does this script write eula=true, and only into
// its own server folder build/server-boot/<loader>/; without it the run is refused before anything is written. The server is installed
// from the loader's own installer into build/server-boot/<loader>/ (the NeoForge 47.1.x download was approved by the owner,
// Q9), the built mod jar (with Seam Kit jarJar-ed in) goes into its mods/, it is fed `stop` once it logs "Done", and the
// log is judged by `judgeLog`. The orchestration needs a compiling tree (T18) and was not run against a live server in T1.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { needles, parseGradleProps, read, repoRoot, reportControl, scanBuffer } from './lib.mjs';

const CLIENT_PACKAGE = 'com.github.minecraftschurlimods.bibliocraft.client';

export function clientClassNames() {
  const dir = path.join(repoRoot, 'forge/src/main/java/com/github/minecraftschurlimods/bibliocraft/client');
  const names = new Set();
  const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { if (e.isDirectory()) walk(path.join(d, e.name)); else if (e.name.endsWith('.java')) names.add(e.name.replace(/\.java$/, '')); } };
  walk(dir);
  // classes that live outside client/ but are client-only
  names.add('ClientUtil');
  return [...names];
}

// -> list of problems; [] = the log shows a clean boot
export function judgeLog(log, clientNames, opts = {}) {
  const p = [];
  if (!/Done \(\d+(\.\d+)?s\)! For help, type "help"/.test(log)) p.push('the log never reaches `Done (..s)! For help, type "help"`');
  if (!/Stopping server|Saving worlds|ThreadedAnvilChunkStorage: All dimensions are saved|All dimensions are saved/.test(log)) p.push('the log shows no clean stop');
  if (/\bFATAL\b|Exception in thread "main"|Crash report saved|Encountered an unexpected exception/.test(log)) p.push('the log holds a crash or a fatal error');
  if (log.includes(`${CLIENT_PACKAGE}.`) || /Attempted to load class [^\n]* for invalid dist DEDICATED_SERVER/.test(log)) p.push(`the log mentions a client-only class (${CLIENT_PACKAGE}.* or an invalid-dist load)`);
  for (const n of clientNames) if (new RegExp(`\\b${n}\\b`).test(log)) p.push(`the log mentions the client class ${n}`);
  if (opts.neoforge && !new RegExp(`neoforge[^\\n]*${opts.neoforge.replace('.', '\\.')}|NeoForge[^\\n]*${opts.neoforge.replace('.', '\\.')}`, 'i').test(log)) p.push(`the log does not show a NeoForge ${opts.neoforge} server`);
  if (!/bibliocraft/i.test(log)) p.push('the log never mentions the bibliocraft mod');
  return p;
}

// The only place eula.txt is ever written: refuses unless the owner set MINECRAFT_EULA=true, and writes only into `dir`.
export function writeEula(dir, env = process.env) {
  if (env.MINECRAFT_EULA !== 'true') throw new Error('MINECRAFT_EULA=true is not set: only the owner accepts the Mojang EULA; this script never does');
  fs.writeFileSync(path.join(dir, 'eula.txt'), 'eula=true\n');
}

export const claimsDir = (env = process.env) => (env.SEAM_CLAIMS_DIR ? path.resolve(env.SEAM_CLAIMS_DIR) : path.resolve(repoRoot, '../../../coordination'));

// A copy of a boot log that is committed (port/reports/integration/) must hold no username or local path (R16): every needles() hit
// is masked, longest first, and nothing is written if a hit is left afterwards.
export function maskLog(text, ns = needles()) {
  let t = text;
  for (const n of [...ns].sort((x, y) => y.length - x.length)) {
    let i = 0;
    while ((i = t.toLowerCase().indexOf(n, i)) >= 0) { t = t.slice(0, i) + '<masked>' + t.slice(i + n.length); i += 8; }
  }
  return t;
}
export function saveMasked(text, file, ns = needles(), mask = maskLog) {
  const masked = mask(text, ns);
  if (scanBuffer(Buffer.from(masked), '', ns).length) throw new Error('the saved boot log would still hold a username or local path after masking; nothing was written');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, masked);
}
export const NEOFORGE_SAVED = path.join(repoRoot, 'port', 'reports', 'integration', 'neoforge-47.1-boot.log');

function installServer(kind, dest, props, cache) {
  const fetchTo = (url, file) => { const r = spawnSync('curl', ['-sSfL', '-o', file, url], { stdio: 'inherit' }); if (r.status !== 0) throw new Error(`download failed: ${url}`); };
  fs.mkdirSync(dest, { recursive: true });
  let url;
  let version;
  if (kind === 'forge') {
    version = `1.20.1-${props.forge_version}`;
    url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${version}/forge-${version}-installer.jar`;
  } else {
    const meta = spawnSync('curl', ['-sSfL', 'https://maven.neoforged.net/releases/net/neoforged/forge/maven-metadata.xml'], { encoding: 'utf8' }).stdout;
    const all = [...meta.matchAll(/<version>(1\.20\.1-47\.1\.[0-9]+)<\/version>/g)].map((m) => m[1]);
    version = all.sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop())).pop();
    if (!version) throw new Error('no NeoForge 47.1.x version found');
    url = `https://maven.neoforged.net/releases/net/neoforged/forge/${version}/forge-${version}-installer.jar`;
  }
  // the installer jar is cached outside the run folder; the run folder itself is emptied at the start of every run
  fs.mkdirSync(cache, { recursive: true });
  const inst = path.join(cache, `installer-${version}.jar`);
  if (!fs.existsSync(inst)) fetchTo(url, inst);
  const r = spawnSync('java', ['-jar', inst, '--installServer', dest], { cwd: dest, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('installer failed');
  return version;
}

async function bootReal(kind, neoVersion) {
  if (process.env.MINECRAFT_EULA !== 'true') throw new Error('MINECRAFT_EULA=true is not set: only the owner accepts the Mojang EULA; this script never does');
  const { checkClaim } = await import('../run-gradle.mjs');
  const chat = 'Bibliocraft T18';
  const claim = checkClaim(chat, claimsDir(), 'test-server-claim.md', 'TEST SERVER');
  if (!claim.ok) throw new Error(`TEST SERVER claim: ${claim.reason}`);
  const props = parseGradleProps(read('gradle.properties'));
  const dest = path.join(repoRoot, 'build', 'server-boot', kind);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  installServer(kind, dest, props, path.join(repoRoot, 'build', 'server-boot', 'cache'));
  writeEula(dest);
  const mods = path.join(dest, 'mods');
  fs.mkdirSync(mods, { recursive: true });
  const libs = path.join(repoRoot, 'forge/build/libs');
  const jars = fs.existsSync(libs) ? fs.readdirSync(libs).filter((f) => f.endsWith('.jar') && !/sources|dev/.test(f)) : [];
  if (jars.length !== 1) throw new Error('expected one built mod jar in forge/build/libs (run :forge:build first)');
  fs.copyFileSync(path.join(libs, jars[0]), path.join(mods, jars[0]));
  const argsFile = fs.readdirSync(path.join(dest, 'libraries'), { recursive: true }).map(String).find((f) => f.endsWith(process.platform === 'win32' ? 'win_args.txt' : 'unix_args.txt'));
  if (!argsFile) throw new Error('the installer left no launch argument file');
  const logFile = path.join(repoRoot, 'build', 'logs', `T18-server-boot-${kind}.log`);
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const out = fs.createWriteStream(logFile);
  const child = spawn('java', ['-Xmx2G', `@libraries/${argsFile.replace(/\\/g, '/')}`, 'nogui'], { cwd: dest });
  let text = '';
  const onData = (d) => { text += d; out.write(d); if (/Done \(\d/.test(text) && !child.killed && !onData.stopped) { onData.stopped = true; child.stdin.write('stop\n'); } };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  const timer = setTimeout(() => { text += '\n[watchdog] 10 minute limit\n'; spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']); }, 600000);
  await new Promise((r) => child.on('close', r));
  clearTimeout(timer);
  out.end();
  if (kind === 'neoforge') saveMasked(text, NEOFORGE_SAVED);
  return text;
}

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

if (argv.includes('--control')) {
  const good = 'Starting minecraft server version 1.20.1\nLoading mod bibliocraft\n[Server thread/INFO]: Done (4.2s)! For help, type "help"\nStopping server\nSaving worlds\n';
  const neoLog = [
    '[main/INFO] [cpw.mods.modlauncher.Launcher/MODLAUNCHER]: ModLauncher running: args [--launchTarget, forgeserver, --fml.neoForgeVersion, 47.1.106, --fml.fmlVersion, 47.1.3]',
    '[main/INFO] [net.neoforged.fml.loading.moddiscovery.ModDiscoverer/SCAN]: Found mod file bibliocraft-1.20.1-1.6.6-port.1.jar of type MOD',
    '[Server thread/INFO] [minecraft/DedicatedServer]: Done (6.8s)! For help, type "help"',
    '[Server thread/INFO] [minecraft/MinecraftServer]: Stopping server',
    '[Server thread/INFO] [minecraft/MinecraftServer]: Saving worlds',
  ].join('\n');
  const ed = fs.mkdtempSync(path.join(os.tmpdir(), 'eula-'));
  let eulaRefused = false, eulaWritten = false;
  try {
    const stray = () => fs.existsSync(path.join(process.cwd(), 'eula.txt')) || fs.existsSync(path.join(repoRoot, 'eula.txt'));
    const strayBefore = stray();
    try { writeEula(ed, {}); } catch { eulaRefused = !fs.existsSync(path.join(ed, 'eula.txt')) && !stray() && !strayBefore; }
    writeEula(ed, { MINECRAFT_EULA: 'true' });
    eulaWritten = fs.readFileSync(path.join(ed, 'eula.txt'), 'utf8').trim() === 'eula=true' && !stray();
  } finally { fs.rmSync(ed, { recursive: true, force: true }); }
  const sd = fs.mkdtempSync(path.join(os.tmpdir(), 'save-'));
  let maskedOk = false, refusedOk = false;
  try {
    const ns = needles();
    const planted = ns.find((n) => n.length >= 3 && (n.includes('/') || n.includes('\\'))) || ns[0];
    const f = path.join(sd, 'a', 'boot.log');
    // the lowercase needle, the home folder in its natural case and in its forward-slash form (the masking is case-insensitive)
    const home = os.homedir();
    saveMasked(`[main/INFO]: gameDir ${planted}/server and ${ns[0]} done\n[main/INFO]: home ${home}\\mods\n[main/INFO]: home ${home.replace(/\\/g, '/')}/mods`, f, ns);
    const back = fs.readFileSync(f, 'utf8');
    maskedOk = scanBuffer(Buffer.from(back), '', ns).length === 0 && back.includes('<masked>') && back.includes('gameDir ') && back.includes('/server');
    const g = path.join(sd, 'b', 'boot.log');
    try { saveMasked(`x ${planted}`, g, ns, (t) => t); } catch { refusedOk = !fs.existsSync(g); }
  } finally { fs.rmSync(sd, { recursive: true, force: true }); }
  const names = ['BCClientEventHandler', 'ClientUtil', 'DynamicBlockModel'];
  const pre = judgeLog(good, names).length === 0;
  const withClient = good.replace('Loading mod bibliocraft', 'Loading mod bibliocraft\nLoading class com.github.minecraftschurlimods.bibliocraft.client.model.DynamicBlockModel');
  const noDone = good.replace(/\[Server thread[^\n]*\n/, '');
  const neo = judgeLog(good, names, { neoforge: '47.1' }).some((x) => x.includes('NeoForge'));
  if (!pre) { console.log('CONTROL FAILED precondition: the canned clean log does not pass'); process.exit(1); }
  process.exit(reportControl('server-boot', [
    ['a canned log with one client class loaded is refused', judgeLog(withClient, names).length > 0],
    ['a canned log that never reaches Done is refused', judgeLog(noDone, names).length > 0],
    ['a canned log that is not a NeoForge 47.1 server is refused by --neoforge', neo],
    ['MINECRAFT_EULA unset: writeEula refuses and no eula.txt appears in the temp server folder, the working directory or the repo root', eulaRefused],
    ['MINECRAFT_EULA=true: writeEula writes eula.txt into the given folder only (none appears in the working directory or the repo root)', eulaWritten],
    ['SEAM_CLAIMS_DIR is honoured for the TEST SERVER claim folder', claimsDir({ SEAM_CLAIMS_DIR: 'x/claims' }) === path.resolve('x/claims')],
    ['a boot log with a planted home path (the lowercase needle, os.homedir() in its natural case and in forward-slash form) is masked before it is saved: the saved file has 0 hits and the rest of each line is kept', maskedOk],
    ['saving is refused (nothing written) when masking leaves a hit', refusedOk],
    ['a canned NeoForge-style 47.1 boot log passes with --neoforge 47.1', judgeLog(neoLog, [], { neoforge: '47.1' }).length === 0],
  ], 9));
}
const neo = arg('--neoforge');
let log;
try {
  if (arg('--log')) log = fs.readFileSync(arg('--log'), 'utf8');
  else if (arg('--task')) log = await bootReal(neo ? 'neoforge' : 'forge', neo);
  else { console.error('usage: node tools/infra/server-boot.mjs (--task T18 [--neoforge 47.1] | --log <file> | --control)'); process.exit(2); }
} catch (e) { console.log(`SERVER BOOT FAILED ${e.message}`); process.exit(1); }
const problems = judgeLog(log, neo ? [] : clientClassNames(), { neoforge: neo });
if (problems.length) { console.log('SERVER BOOT FAILED\n' + problems.join('\n')); process.exit(1); }
console.log(neo ? `SERVER BOOT OK neoforge ${neo}` : 'SERVER BOOT OK no client classes');
