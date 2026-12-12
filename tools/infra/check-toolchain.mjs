// G4: reads build/reports/toolchain.json (written by `:forge:toolchainReport` from the really resolved dependencies,
// the Java toolchain and the task list; never the build files) and checks Minecraft 1.20.1, Forge >= 47.4.0, Parchment,
// the three Seam Kit jars, JEI, Buzzier Bees, Blueprint, Java 17 and the four run tasks.
//   --task T1   (re)generate the report through tools/run-gradle.mjs, then check it
//   --report <file>   check an existing report only
//   --control   canned reports: one without Forge 47.4 and one on Java 21 are refused
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, runNode } from './lib.mjs';

const ids = (r, config) => ((r.configs || {})[config] || []).map((x) => x.id).filter(Boolean);
const find = (r, configs, re) => configs.flatMap((c) => ids(r, c)).find((i) => re.test(i));

export function validate(r) {
  const p = [];
  const forge = find(r, ['neoForgeConfigOnly'], /^net\.minecraftforge:forge:1\.20\.1-47\.(\d+)\.(\d+)$/);
  const fm = forge && /47\.(\d+)\.(\d+)$/.exec(forge);
  if (!forge) p.push('no net.minecraftforge:forge:1.20.1-47.x resolved (Minecraft 1.20.1)');
  else if (Number(fm[1]) < 4) p.push(`Forge ${forge} is below 47.4.0`);
  if (!find(r, ['parchmentData'], /^org\.parchmentmc\.data:parchment-1\.20\.1:2023\.09\.03$/)) p.push('Parchment 1.20.1-2023.09.03 not resolved');
  for (const n of ['common', 'forge', 'fabric']) {
    const all = Object.keys(r.configs || {}).flatMap((c) => ids(r, c));
    if (!all.includes(`io.github.livingtable-ctrl:seamkit-${n}:0.1.0+1.20.1`)) p.push(`Seam Kit seamkit-${n} 0.1.0+1.20.1 not resolved`);
  }
  if (!find(r, ['jarJar'], /^io\.github\.livingtable-ctrl:seamkit-forge:0\.1\.0\+1\.20\.1$/)) p.push('Seam Kit forge jar is not in jarJar');
  const jeiApi = find(r, ['modCompileOnly'], /^mezz\.jei:jei-1\.20\.1-(forge|common)-api:15\.75\.0\.244$/);
  if (!jeiApi) p.push('JEI 15.75.0.244 API not resolved for compile');
  if (!find(r, ['modRuntimeOnly'], /^mezz\.jei:jei-1\.20\.1-forge:15\.75\.0\.244$/)) p.push('JEI 15.75.0.244 runtime not resolved');
  if (!find(r, ['modRuntimeOnly'], /^maven\.modrinth:buzzier-bees:6\.0\.\d+$/)) p.push('Buzzier Bees 6.0.x not resolved for dev runs');
  if (!find(r, ['modRuntimeOnly'], /^maven\.modrinth:blueprint:7\.1\.\d+$/)) p.push('Blueprint 7.1.x not resolved for dev runs');
  if (!find(r, ['modDataRuntimeOnly'], /^maven\.modrinth:buzzier-bees:6\.0\.\d+$/) || !find(r, ['modDataRuntimeOnly'], /^maven\.modrinth:blueprint:7\.1\.\d+$/)) p.push('Buzzier Bees / Blueprint missing from the datagen classpath');
  if (!r.java || r.java.version !== 17 || r.java.declared !== 17) p.push(`Java toolchain is ${r.java && r.java.version} (declared ${r.java && r.java.declared}), expected 17`);
  for (const t of ['runClient', 'runServer', 'runData', 'runGameTestServer']) if (!(r.tasks || []).includes(t)) p.push(`task ${t} does not exist`);
  const test = (r.classpaths || {})['test.runtime'];
  if (!test || !test.length) p.push('the test source set has no runtime classpath');
  return p;
}

const canned = () => ({
  java: { version: 17, declared: 17 },
  tasks: ['runClient', 'runServer', 'runData', 'runGameTestServer'],
  classpaths: { 'test.runtime': ['x.jar'] },
  configs: {
    neoForgeConfigOnly: [{ id: 'net.minecraftforge:forge:1.20.1-47.4.10' }],
    parchmentData: [{ id: 'org.parchmentmc.data:parchment-1.20.1:2023.09.03' }],
    jarJar: [{ id: 'io.github.livingtable-ctrl:seamkit-forge:0.1.0+1.20.1' }],
    seamkitCommon: [{ id: 'io.github.livingtable-ctrl:seamkit-common:0.1.0+1.20.1' }],
    seamkitFabric: [{ id: 'io.github.livingtable-ctrl:seamkit-fabric:0.1.0+1.20.1' }],
    modImplementation: [{ id: 'io.github.livingtable-ctrl:seamkit-forge:0.1.0+1.20.1' }],
    modCompileOnly: [{ id: 'mezz.jei:jei-1.20.1-forge-api:15.75.0.244' }, { id: 'mezz.jei:jei-1.20.1-common-api:15.75.0.244' }],
    modRuntimeOnly: [{ id: 'mezz.jei:jei-1.20.1-forge:15.75.0.244' }, { id: 'maven.modrinth:buzzier-bees:6.0.1' }, { id: 'maven.modrinth:blueprint:7.1.5' }],
    modDataRuntimeOnly: [{ id: 'maven.modrinth:buzzier-bees:6.0.1' }, { id: 'maven.modrinth:blueprint:7.1.5' }],
  },
});

const argv = process.argv.slice(2);
if (argv.includes('--control')) {
  const good = canned();
  const noForge = canned(); noForge.configs.neoForgeConfigOnly = [{ id: 'net.minecraftforge:forge:1.20.1-47.3.0' }];
  const java21 = canned(); java21.java.version = 21;
  if (validate(good).length) { console.log('CONTROL FAILED the canned good report does not pass:', validate(good)); process.exit(1); }
  process.exit(reportControl('check-toolchain', [
    ['a canned report missing Forge 47.4 is refused', validate(noForge).some((x) => x.includes('47.4'))],
    ['a canned report with Java 21 is refused', validate(java21).some((x) => x.includes('Java'))],
  ], 2));
} else {
  const rp = path.join(repoRoot, 'forge/build/reports/toolchain.json');
  const rep = argv.indexOf('--report');
  if (rep < 0) {
    const r = runNode('tools/run-gradle.mjs', ['--task', 'T1', ':forge:toolchainReport']);
    if (r.status !== 0) { console.log(`TOOLCHAIN FAILED toolchainReport did not run (exit ${r.status}): ${(r.stderr || r.stdout).split('\n').filter((l) => /REFUSED|FAILED|went wrong/.test(l)).join(' ')}`); process.exit(1); }
  }
  const file = rep >= 0 ? argv[rep + 1] : rp;
  const problems = validate(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (problems.length) { console.log('TOOLCHAIN FAILED\n' + problems.join('\n')); process.exit(1); }
  if (rep < 0) {
    // -Dbibliocraft.* forwarding: a property given to Gradle must reach the game JVM of every run (and only then)
    const without = JSON.parse(fs.readFileSync(file, 'utf8'));
    const r = runNode('tools/run-gradle.mjs', ['--task', 'T1', ':forge:toolchainReport', '-Dbibliocraft.probe=forwarded']);
    if (r.status !== 0) { console.log('TOOLCHAIN FAILED the probe run did not run'); process.exit(1); }
    const withProbe = JSON.parse(fs.readFileSync(file, 'utf8'));
    const bad = ['client', 'server', 'data', 'gameTestServer'].filter((n) => (withProbe.runClasspaths[n].systemProperties || {})['bibliocraft.probe'] !== 'forwarded' || 'bibliocraft.probe' in (without.runClasspaths[n].systemProperties || {}));
    if (bad.length) { console.log(`TOOLCHAIN FAILED -Dbibliocraft.probe was not forwarded to run(s): ${bad.join(', ')}`); process.exit(1); }
    console.log('-Dbibliocraft.* forwarding OK: the probe reached the client, server, data and gameTestServer runs');
  }
  console.log('TOOLCHAIN OK Minecraft 1.20.1, Forge 47.4.x, Parchment 2023.09.03, 3 Seam Kit jars, JEI 15.75.0.244, Buzzier Bees 6.0.x, Blueprint 7.1.x, Java 17, run tasks present');
}
