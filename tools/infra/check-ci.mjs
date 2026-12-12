// G15: the CI workflow builds with Java 17 on every push, runs runGameTestServer and checks its result, and runs the
// Node checks (silent-override lint, residue scan, path scan). --control: a Java 21 workflow and one without the GameTest
// step are refused (the second case also requires a piped run to have pipefail).
import fs from 'node:fs';
import path from 'node:path';
import { read, repoRoot, reportControl } from './lib.mjs';

export function validate(raw) {
  const text = raw.replace(/\r\n?/g, '\n'); // a Windows checkout has CRLF
  const p = [];
  if (!/^on:\s*\n(?:\s+.*\n)*?\s+push:/m.test(text) && !/^on:\s*\[[^\]]*push/m.test(text) && !/^on:\s*push/m.test(text)) p.push('the workflow does not run on push');
  const versions = [...text.matchAll(/java-version:\s*['"]?(\d+)/g)].map((m) => m[1]);
  if (!versions.length) p.push('no setup-java java-version');
  if (versions.some((v) => v !== '17')) p.push(`java-version ${versions.find((v) => v !== '17')} is not 17`);
  if (!/runGameTestServer/.test(text)) p.push('no runGameTestServer step');
  // a piped GameTest run must fail on Gradle's own exit code (pipefail), not tee's: `shell: bash` (which adds -eo pipefail) or set -o pipefail
  // judged on the step that runs it: `shell: bash` or `set -o pipefail` inside that step (not in another step, not in a comment)
  for (const step of text.split(/^      - /m).filter((x) => /runGameTestServer[^\n]*\|\s*tee/.test(x))) {
    const code = step.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    if (!/^\s+shell:\s*bash\s*$/m.test(code) && !/^\s*set\s+-[a-z]*o\s+pipefail/m.test(code)) p.push('the piped GameTest run has no pipefail (use `shell: bash` in that step)');
  }
  if (!/check-gametest-result\.mjs/.test(text)) p.push('the GameTest result is not checked');
  if (!/:forge:build/.test(text)) p.push('no build step');
  for (const [re, name] of [[/silent-override\.mjs/, 'silent-override lint'], [/residue\.mjs/, 'residue scan'], [/scan-paths\.mjs/, 'path scan']]) if (!re.test(text)) p.push(`no ${name} step`);
  return p;
}

if (process.argv.includes('--control')) {
  const good = fs.readFileSync(path.join(repoRoot, '.github/workflows/build.yml'), 'utf8');
  if (validate(good).length) { console.log('CONTROL FAILED precondition: the real workflow does not pass'); process.exit(1); }
  const java21 = good.replace('java-version: 17', 'java-version: 21');
  const noGameTest = good.replace(/      - name: GameTests[\s\S]*?(?=      - name: Check the GameTest result)/, '');
  const noPipefail = good.replace(/        shell: bash\r?\n/, '');
  const wrongStep = good.replace(/        shell: bash\r?\n/, '').replace(/(      - name: Build\r?\n)/, '$1        shell: bash\n');
  const commentOnly = good.replace(/        shell: bash\r?\n/, '        # pipefail is not set here\n');
  const crlf = good.replace(/\r?\n/g, '\r\n');
  process.exit(reportControl('check-ci', [
    ['a workflow on Java 21 is refused (and the workflow still passes with CRLF line endings)', validate(java21).some((x) => x.includes('not 17')) && validate(crlf).length === 0],
    ['a workflow without the GameTest step, and one whose piped GameTest run has no pipefail (missing, only in another step, only in a comment, also with CRLF), are refused', validate(noGameTest).includes('no runGameTestServer step') && validate(noPipefail).some((x) => x.includes('pipefail')) && validate(wrongStep).some((x) => x.includes('pipefail')) && validate(commentOnly).some((x) => x.includes('pipefail')) && validate(noPipefail.replace(/\r?\n/g, '\r\n')).some((x) => x.includes('pipefail'))],
  ], 2));
} else {
  const dir = path.join(repoRoot, '.github/workflows');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)) : [];
  if (!files.length) { console.log('CI CONFIG FAILED no workflow'); process.exit(1); }
  const problems = files.flatMap((f) => validate(read(path.join('.github/workflows', f))).map((x) => `${f}: ${x}`));
  if (problems.length) { console.log('CI CONFIG FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`CI CONFIG OK ${files.join(', ')}: Java 17 on push, GameTests with a checked result, Node checks`);
}
