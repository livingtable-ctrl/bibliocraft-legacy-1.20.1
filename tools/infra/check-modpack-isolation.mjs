// G8/G9: the modpack hook (forge/build.gradle applies forge/modpack.gradle only with -Pbibliocraft.modpack) is off by
// default and isolated.
//   node tools/infra/check-modpack-isolation.mjs --task T1            both parts (runs Gradle through tools/run-gradle.mjs)
//   node tools/infra/check-modpack-isolation.mjs --task T1 --control  planted faults (gradle.properties; implementation dep)
//   node tools/infra/check-modpack-isolation.mjs --log-says-off <log>   MODPACK HOOK OFF only for a log with `modpack hook: off`
//   node tools/infra/check-modpack-isolation.mjs --control-log          planted logs
// Part 1: `bibliocraft.modpack` is absent from every gradle.properties the build reads and from the environment, and a
// default build prints `modpack hook: off`. Part 2: with a sample forge/modpack.gradle, the built jar sha256, the resolved
// runtime classpath and the classpath of each non-modpack run (client, server, data, gameTestServer) are identical with
// and without -Pbibliocraft.modpack. At T1 the whole tree does not compile on 1.20.1, so the jar is the resources-only jar
// (`:forge:jar` with the compile tasks excluded); the classpath comparison is what catches a dependency.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { repoRoot, reportControl, runNode, tmpDir, rmDir } from './lib.mjs';

const PROP = 'bibliocraft.modpack';
const ENV = 'ORG_GRADLE_PROJECT_bibliocraft.modpack';
const RUNS = ['client', 'server', 'data', 'gameTestServer'];
const MODPACK = path.join(repoRoot, 'forge', 'modpack.gradle');
const SAMPLE = `// Sample modpack.gradle written by tools/infra/check-modpack-isolation.mjs (removed again).
println 'modpack sample applied'
configurations { modpackSample }
`;
// a dependency that is on no classpath of this build today (checked by the control itself)
const PLANT = 'org.apiguardian:apiguardian-api:1.1.2';
const BAD_SAMPLE = `${SAMPLE}dependencies { implementation '${PLANT}' }\n`;
const BAD_SAMPLE_ADDITIONAL = `${SAMPLE}dependencies { additionalRuntimeClasspath '${PLANT}' }\n`;

export function gradlePropertiesFiles(root = repoRoot, env = process.env) {
  const files = ['gradle.properties', 'forge/gradle.properties', 'common/gradle.properties', 'buildSrc/gradle.properties'].map((f) => path.join(root, f));
  files.push(path.join(env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle'), 'gradle.properties'));
  return files;
}

export function part1(files, env = process.env) {
  const problems = [];
  for (const f of files) if (fs.existsSync(f) && fs.readFileSync(f, 'utf8').includes(PROP)) problems.push(`${PROP} is set in ${path.basename(path.dirname(f))}/${path.basename(f)}`);
  if (ENV in env) problems.push(`the environment variable ${ENV} is set`);
  return problems;
}

export const logSaysOff = (log) => /modpack hook: off/.test(log) && !/modpack hook: on/.test(log);

function gradle(extraArgs, label) {
  const r = runNode('tools/run-gradle.mjs', ['--task', 'T1', ':forge:toolchainReport', ':forge:jar', '--rerun', '-x', ':forge:compileJava', '-x', ':forge:compileApiJava', '-x', ':forge:reobfJar', ...extraArgs], { maxBuffer: 1 << 28 });
  const out = (r.stdout || '') + (r.stderr || '');
  if (r.status !== 0) throw new Error(`${label}: Gradle run failed (exit ${r.status}): ${out.split(/\r?\n/).filter((l) => /REFUSED|FAILED|went wrong|error/i.test(l)).slice(0, 4).join(' | ')}`);
  const report = JSON.parse(fs.readFileSync(path.join(repoRoot, 'forge/build/reports/toolchain.json'), 'utf8'));
  const libs = path.join(repoRoot, 'forge/build/devlibs');
  const jars = fs.readdirSync(libs).filter((f) => f.endsWith('.jar') && !f.endsWith('-sources.jar'));
  if (jars.length !== 1) throw new Error(`${label}: expected one jar in forge/build/devlibs, found ${jars.length}`);
  const jar = crypto.createHash('sha256').update(fs.readFileSync(path.join(libs, jars[0]))).digest('hex');
  return { out, report, jar };
}

export function compare(a, b) {
  const p = [];
  if (a.jar !== b.jar) p.push('the built jar differs');
  const rt = (x) => JSON.stringify((x.report.classpaths || {})['main.runtime']);
  if (rt(a) !== rt(b)) p.push('the resolved runtimeClasspath differs');
  // each run: the source-set classpath, ModDevGradle's legacy classpath, modules-only and additional runtime classpath,
  // and the run's system properties, JVM and program arguments and environment (every field of the report entry)
  for (const run of RUNS) {
    const ra = (a.report.runClasspaths || {})[run];
    const rb = (b.report.runClasspaths || {})[run];
    if (!ra || !ra.classpath || !ra.classpath.length || !ra.legacyClasspath) { p.push(`run ${run} has no classpath in the report`); continue; }
    for (const field of Object.keys(ra)) if (JSON.stringify(ra[field]) !== JSON.stringify((rb || {})[field])) p.push(`the ${run} run classpath differs in ${field}`);
  }
  return p;
}

// runs `fn` with forge/modpack.gradle holding `content` (the real file, if there is one, is restored afterwards)
function withModpackFile(content, fn) {
  const had = fs.existsSync(MODPACK);
  const saved = had ? fs.readFileSync(MODPACK) : null;
  if (content !== null) fs.writeFileSync(MODPACK, content);
  try { return fn(); } finally { if (had) fs.writeFileSync(MODPACK, saved); else fs.rmSync(MODPACK, { force: true }); }
}

const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };

if (arg('--log-says-off')) {
  const log = fs.readFileSync(arg('--log-says-off'), 'utf8');
  if (!logSaysOff(log)) { console.log('MODPACK HOOK NOT OFF: the log has no `modpack hook: off`, or it also says `on`'); process.exit(1); }
  console.log('MODPACK HOOK OFF');
} else if (argv.includes('--control-log')) {
  process.exit(reportControl('log-says-off', [
    ['a log that says `modpack hook: on` is refused', !logSaysOff('> Configure project :forge\nmodpack hook: on\n')],
    ['a log with no hook line is refused', !logSaysOff('> Configure project :forge\nBUILD SUCCESSFUL\n')],
  ], 2));
} else if (argv.includes('--control')) {
  let cases;
  const t = tmpDir('modpack-control');
  try {
    // fault 1: bibliocraft.modpack=true in a gradle.properties must fail part 1
    const planted = path.join(t, 'gradle.properties');
    fs.writeFileSync(planted, `${PROP}=true\n`);
    const f1 = part1([planted], {}).length > 0 && part1([path.join(t, 'none.properties')], {}).length === 0;
    // fault 2: an `implementation` dependency in the sample must fail part 2 through the classpath comparison
    const a = withModpackFile(SAMPLE, () => gradle([], 'default build'));
    if (JSON.stringify(a.report) .includes('apiguardian')) throw new Error(`${PLANT} is already on a classpath; pick another planted dependency`);
    const bad = withModpackFile(BAD_SAMPLE, () => gradle([`-P${PROP}=true`], 'bad sample'));
    const problems = compare(a, bad);
    const f2 = problems.some((x) => x.includes('runtimeClasspath') || x.includes('run classpath')) && !problems.some((x) => x.includes('jar differs'));
    const bad2 = withModpackFile(BAD_SAMPLE_ADDITIONAL, () => gradle([`-P${PROP}=true`], 'additionalRuntimeClasspath sample'));
    const p2 = compare(a, bad2);
    console.log(`${p2.some((x) => x.includes('additionalRuntimeClasspath')) ? 'ok  ' : 'FAIL'} (extra guard, not counted) a dependency added to additionalRuntimeClasspath is caught: ${p2.join('; ') || 'nothing'}`);
    if (!p2.some((x) => x.includes('additionalRuntimeClasspath'))) throw new Error('additionalRuntimeClasspath leak not caught');
    console.log(`(the planted dependency changed: ${problems.join('; ') || 'nothing'})`);
    cases = [['bibliocraft.modpack=true in gradle.properties fails part 1', f1], ['a modpack.gradle that adds an implementation dependency fails part 2 (classpaths, not the jar)', f2]];
  } catch (e) { console.log(`CONTROL FAILED ${e.message}`); process.exit(1); } finally { rmDir(t); }
  process.exit(reportControl('check-modpack-isolation', cases, 2));
} else {
  const p1 = part1(gradlePropertiesFiles());
  if (p1.length) { console.log('MODPACK PART 1 FAILED\n' + p1.join('\n')); process.exit(1); }
  try {
    const sampleActive = !fs.existsSync(MODPACK);
    const off = withModpackFile(sampleActive ? SAMPLE : null, () => gradle([], 'default build'));
    if (sampleActive && /modpack sample applied/.test(off.out)) { console.log('MODPACK PART 1 FAILED the sample modpack.gradle ran in a default build'); process.exit(1); }
    if (!logSaysOff(off.out)) { console.log('MODPACK PART 1 FAILED a default build did not print `modpack hook: off`'); process.exit(1); }
    console.log('modpack hook: off (default build, nothing stripped or overridden)');
    const on = withModpackFile(sampleActive ? SAMPLE : null, () => gradle([`-P${PROP}=true`], 'modpack build'));
    if (sampleActive && !/modpack sample applied/.test(on.out)) { console.log('MODPACK PART 2 FAILED the sample modpack.gradle was not applied with the property'); process.exit(1); }
    if (!/modpack hook: on/.test(on.out)) { console.log('MODPACK PART 2 FAILED the property did not switch the hook on'); process.exit(1); }
    const problems = compare(off, on);
    if (problems.length) { console.log('MODPACK PART 2 FAILED\n' + problems.join('\n')); process.exit(1); }
    console.log(`MODPACK HOOK ISOLATED jar, runtimeClasspath, 4 run classpaths (jar sha256 ${off.jar.slice(0, 12)}…, ${off.report.classpaths['main.runtime'].length} runtime entries)`);
  } catch (e) { console.log(`MODPACK FAILED ${e.message}`); process.exit(1); }
}
