// G5: the three Seam Kit jars in libs/ have the sha256 of the assets of the GitHub release v0.1.0+1.20.1.
// Digests come from the release API at check time. --control: a jar with one byte changed is refused.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, reportControl, tmpDir, rmDir, exitClean } from './lib.mjs';

const RELEASE = 'https://api.github.com/repos/livingtable-ctrl/seamkit/releases/tags/v0.1.0%2B1.20.1';
const NAMES = ['common', 'forge', 'fabric'].map((n) => `seamkit-${n}-0.1.0+1.20.1.jar`);

const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

export function compare(dir, digests) {
  const problems = [];
  for (const n of NAMES) {
    const f = path.join(dir, n);
    if (!fs.existsSync(f)) { problems.push(`${n}: missing`); continue; }
    if (!digests[n]) { problems.push(`${n}: no release digest`); continue; }
    if (sha(f) !== digests[n]) problems.push(`${n}: sha256 differs from the release asset`);
  }
  return problems;
}

async function releaseDigests() {
  const res = await fetch(RELEASE, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'port-check' } });
  if (!res.ok) throw new Error(`release API answered ${res.status}`);
  const data = await res.json();
  const out = {};
  for (const a of data.assets) if (a.digest) out[a.name] = a.digest.replace(/^sha256:/, '');
  return out;
}

if (process.argv.includes('--control')) {
  const libs = path.join(repoRoot, 'libs');
  const digests = Object.fromEntries(NAMES.map((n) => [n, sha(path.join(libs, n))]));
  const t = tmpDir('libs-control');
  try {
    for (const n of NAMES) fs.copyFileSync(path.join(libs, n), path.join(t, n));
    const clean = compare(t, digests).length === 0;
    const buf = fs.readFileSync(path.join(t, NAMES[1]));
    buf[buf.length >> 1] ^= 1;
    fs.writeFileSync(path.join(t, NAMES[1]), buf);
    const tampered = compare(t, digests).length > 0;
    exitClean(t, reportControl('check-libs', [['clean copy passes', clean], ['a jar with one byte changed is refused', tampered]]));
  } finally { rmDir(t); }
} else {
  try {
    const digests = await releaseDigests();
    const problems = compare(path.join(repoRoot, 'libs'), digests);
    const sums = Object.fromEntries(fs.readFileSync(path.join(repoRoot, 'libs', 'SHA256SUMS'), 'utf8').split(/\r?\n/).map((x) => /^([0-9a-f]{64}) \*?(.+)$/.exec(x)).filter(Boolean).map((x) => [x[2], x[1]]));
    for (const n of NAMES) if (sums[n] !== digests[n]) problems.push(`${n}: libs/SHA256SUMS disagrees with the release digest`);
    if (problems.length) { console.log('LIBS FAILED\n' + problems.join('\n')); process.exit(1); }
    console.log(`LIBS OK ${NAMES.length} jars match the release v0.1.0+1.20.1`);
  } catch (e) { console.log(`LIBS FAILED ${e.message}`); process.exit(1); }
}
