// G2: every upstream file of 52b2346 src/** is present under forge/src/** with the identical blob, except the files
// listed in port/notes/T1/replaced.md (one `- <path>: <reason>` line each). G3 (--control): planted faults.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { git, read, repoRoot, tmpDir, rmDir, UPSTREAM_BASE, exitClean } from './lib.mjs';

function upstreamBlobs() {
  const out = git(['ls-tree', '-r', '-z', UPSTREAM_BASE, '--', 'src']);
  const map = new Map();
  for (const rec of out.split('\0').filter(Boolean)) {
    const m = /^\d+ blob ([0-9a-f]{40})\t(.*)$/.exec(rec);
    if (m) map.set(m[2], m[1]);
  }
  return map;
}

export function replacedList() {
  let text = '';
  try { text = read('port/notes/T1/replaced.md'); } catch { return new Map(); }
  const map = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^- `?(src\/[^:`]+?)`?\s*:\s*(\S.*)$/.exec(line);
    if (m) map.set(m[1].trim(), m[2].trim());
  }
  return map;
}

// Hashes files as git would store them (clean filters on for the repo's working tree, off for temp copies).
function blobShas(baseDir, rels, filters) {
  const files = rels.map((r) => path.join(baseDir, r));
  const present = files.filter((f) => fs.existsSync(f));
  const shas = new Map();
  if (present.length) {
    const args = ['hash-object', '--stdin-paths'];
    if (!filters) args.splice(1, 0, '--no-filters');
    const out = execFileSync('git', args, { cwd: repoRoot, input: present.join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28 });
    out.split(/\r?\n/).filter(Boolean).forEach((s, i) => shas.set(present[i], s));
  }
  return rels.map((r) => shas.get(path.join(baseDir, r)) || null);
}

// root: folder holding forge/src/**; returns problems.
export function compareTree(root, filters, replaced = new Map()) {
  const up = upstreamBlobs();
  const rels = [...up.keys()];
  const targets = rels.map((r) => `forge/${r}`);
  const got = blobShas(root, targets, filters);
  const problems = [];
  let same = 0;
  rels.forEach((r, i) => {
    if (replaced.has(r)) { if (got[i] === null) problems.push(`${r}: listed as replaced but missing`); return; }
    if (got[i] === null) problems.push(`${r}: missing under forge/`);
    else if (got[i] !== up.get(r)) problems.push(`${r}: blob differs`);
    else same++;
  });
  return { problems, same, total: rels.length };
}

if (process.argv.includes('--control')) {
  const t = tmpDir('move-control');
  try {
    const tar = path.join(t, 'up.tar');
    execFileSync('git', ['-c', 'core.autocrlf=false', 'archive', '--format=tar', '-o', tar, UPSTREAM_BASE, 'src'], { cwd: repoRoot });
    const clean = path.join(t, 'clean');
    fs.mkdirSync(path.join(clean, 'forge'), { recursive: true });
    spawnSync('tar', ['-xf', 'up.tar', '-C', 'clean/forge'], { cwd: t, stdio: 'inherit' });
    const files = [...upstreamBlobs().keys()];
    const cleanProblems = compareTree(clean, false).problems; const okClean = cleanProblems.length === 0; if (!okClean) console.log(cleanProblems.slice(0, 5).join('\n'));
    // fault 1: one byte changed
    const f1 = path.join(clean, 'forge', files.find((f) => f.endsWith('.java')));
    const orig = fs.readFileSync(f1);
    const changed = Buffer.from(orig); changed[0] = changed[0] ^ 1;
    fs.writeFileSync(f1, changed);
    const byteFault = compareTree(clean, false).problems.some((p) => p.includes('blob differs'));
    fs.writeFileSync(f1, orig);
    // fault 2: one file deleted
    const f2 = path.join(clean, 'forge', files.find((f) => f.endsWith('.png')));
    fs.rmSync(f2);
    const delFault = compareTree(clean, false).problems.some((p) => p.includes('missing'));
    exitClean(t, reportControlSummary(okClean, byteFault, delFault));
  } finally { rmDir(t); }
} else {
  const replaced = replacedList();
  const { problems, same, total } = compareTree(repoRoot, true, replaced);
  // the committed tree decides, not uncommitted edits: forge/src must also be clean in the working tree and the index
  const dirty = git(['status', '--porcelain', '--', 'forge/src']).split(/\r?\n/).filter(Boolean);
  for (const d of dirty) problems.push(`uncommitted change under forge/src: ${d.trim()}`);
  const bad = problems;
  if (bad.length) { console.log(`MOVE FAILED ${bad.length} problem(s)`); bad.slice(0, 20).forEach((p) => console.log(p)); process.exit(1); }
  console.log(`MOVE OK ${same} identical blobs, ${replaced.size} replaced (listed in port/notes/T1/replaced.md), ${total} upstream files`);
}

function reportControlSummary(a, b, c) {
  // G3 expects CONTROL OK 2/2: the two planted faults; the clean copy is a precondition.
  console.log(`${a ? 'ok  ' : 'FAIL'} clean copy passes (precondition)`);
  console.log(`${b ? 'ok  ' : 'FAIL'} one byte changed is refused`);
  console.log(`${c ? 'ok  ' : 'FAIL'} one file deleted is refused`);
  const n = (b ? 1 : 0) + (c ? 1 : 0);
  const good = a && n === 2;
  console.log(good ? 'CONTROL OK 2/2' : `CONTROL FAILED ${n}/2`);
  return good ? 0 : 1;
}
