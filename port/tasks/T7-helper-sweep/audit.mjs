// T7 audit (ruling R5-22): the sweep changed only what T2's rules change. Every changed line of forge/src against the upstream commit must be an import line,
// a K3/K4 constant, or (resources) a resource path/key; anything else is refused.
//   node port/tasks/T7-helper-sweep/audit.mjs <rev>              run from the port repository root; prints AUDIT OK or AUDIT FAILED
//   node port/tasks/T7-helper-sweep/audit.mjs --resources <dir>  the hand-made resources: mods.toml renamed, no neoforge: key, no singular datapack folder; never passes on an empty folder
//   node port/tasks/T7-helper-sweep/audit.mjs --control          planted faults (temp repository under os.tmpdir(), never a real repo)
// How a changed file is judged: T2's rewrite engine (tools/port-helper/rewrite/engine.mjs + mapping-table.json, imported, not copied) is run on the upstream
// text of the file, and the working file must EQUAL that output exactly (so an edited, deleted, duplicated or moved line is refused, and so is a rule not yet applied).
// A deleted file and an added file are refused too. The audit reads the working tree and refuses when forge/src has uncommitted changes, so its answer is about HEAD.
// Resources: the sweep changes none (the hand-made resource folder holds no data/ file and no `neoforge:` key: T7 G2), so ANY changed, added or removed
// non-Java file under forge/src is refused, except the files the toolchain replaced (port/notes/T1/replaced.md) and the two files T1 added.
// ACCEPTED BY DESIGN (Info, R23: crafted input in an internal tool): a hand-edited mapping-table.json or replaced.md widens what is judged explained (they are
// repository files under review); the file list read from git is trusted.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// under the mutation sweep this file runs from a temp copy; SWEEP_ORIGIN_DIR is the real folder
const ROOT = path.resolve(process.env.SWEEP_ORIGIN_DIR || HERE, '..', '..', '..');
const rw = (f) => import(pathToFileURL(path.join(ROOT, 'tools', 'port-helper', 'rewrite', f)).href);
const { rewriteSource } = await rw('engine.mjs');
const { loadTable } = await rw('table.mjs');
const { unifiedDiff } = await rw('diff.mjs');
const TABLE = path.join(ROOT, 'tools', 'port-helper', 'rewrite', 'mapping-table.json');
// files T1 added that upstream does not have (T1 ledger G6 and the resource pack metadata)
const T1_ADDED = ['main/resources/META-INF/mods.toml', 'main/resources/pack.mcmeta'];

const gitOut = (cwd, args, opts = {}) => execFileSync('git', args, { cwd, encoding: opts.buffer ? null : 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'], input: opts.input });

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

// the +/- lines of a diff, as '+text' / '-text' strings
function changedLines(a, b) {
  return unifiedDiff('f', a, b, 0).split('\n').slice(2).filter((l) => l[0] === '+' || l[0] === '-');
}

function replacedPaths(root) {
  const f = path.join(root, 'port', 'notes', 'T1', 'replaced.md');
  if (!fs.existsSync(f)) return [];
  const head = fs.readFileSync(f, 'utf8').split(/^## /m)[0];
  return [...head.matchAll(/^- src\/(\S+?):/gm)].map((m) => m[1]);
}

// returns { problems: string[], files, javaChanged, lines }
export function audit(root, rev, { requireClean = true } = {}) {
  const problems = [];
  let rows;
  try {
    gitOut(root, ['rev-parse', '--verify', `${rev}^{commit}`]);
    rows = gitOut(root, ['ls-tree', '-r', rev, '--', 'src']).split('\n').filter(Boolean).map((l) => { const m = /^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(l); return { sha: m[1], rel: m[2].slice(4) }; });
  } catch (e) { return { problems: [`cannot read upstream revision ${rev}: ${String(e.message).split('\n')[0]}`], files: 0, javaChanged: 0, lines: 0 }; }
  if (!rows.length) return { problems: [`revision ${rev} has no src/ tree`], files: 0, javaChanged: 0, lines: 0 };
  const base = new Map(rows.map((r) => [r.rel, r.sha]));
  const srcDir = path.join(root, 'forge', 'src');
  const work = walk(srcDir).map((p) => path.relative(srcDir, p).split(path.sep).join('/'));
  const exempt = new Set([...replacedPaths(root), ...T1_ADDED]);
  const table = loadTable(TABLE);
  // the working tree is what is read: an uncommitted edit (or a committed one reverted on disk) would make the result say nothing about HEAD
  if (requireClean && gitOut(root, ['status', '--porcelain', '--', 'forge/src']).trim() !== '') problems.push('forge/src has uncommitted changes (the audit judges what is committed: commit or revert them first)'); // cond:dirty
  // working blob ids in one git process
  const shas = gitOut(root, ['hash-object', '--stdin-paths'], { input: work.map((r) => path.join(srcDir, r)).join('\n') + '\n' }).split('\n').filter(Boolean);
  let javaChanged = 0, lines = 0;
  work.forEach((rel, i) => {
    if (exempt.has(rel)) return;
    if (!base.has(rel)) { problems.push(`${rel}: a file upstream does not have (added)`); return; } // cond:added
    if (base.get(rel) === shas[i]) return;
    if (!rel.endsWith('.java')) { problems.push(`${rel}: a non-Java file changed (the sweep changes no resource)`); return; } // cond:resource
    const orig = gitOut(root, ['show', `${rev}:src/${rel}`]);
    const now = fs.readFileSync(path.join(srcDir, rel), 'utf8').replace(/\r\n/g, '\n'); // a Windows checkout may hold CRLF while the committed blob is LF (git hash-object above filters the same way)
    // the working text must equal the engine's output on the upstream text, exactly: a line the rules would rewrite that was deleted, duplicated or moved differs too
    const expected = rewriteSource(orig, table).out.replace(/\r\n/g, '\n');
    javaChanged++;
    if (now === expected) { lines += changedLines(orig, now).length; return; }
    for (const l of changedLines(expected, now).slice(0, 20)) problems.push(`${rel}: differs from what the rules produce on the upstream text: ${l.slice(0, 120)}`); // cond:line
  });
  for (const rel of base.keys()) if (!exempt.has(rel) && !work.includes(rel)) problems.push(`${rel}: an upstream file is gone (deleted)`); // cond:deleted
  return { problems, files: work.length, javaChanged, lines };
}

const TEXT_EXT = /\.(json|mcmeta|toml|cfg|properties|lang|txt)$/i;
const SINGULAR = /(^|\/)data\/[^/]+\/(recipe|loot_table|advancement|tags\/item|tags\/block)(\/|$)/;
// returns { problems, files, texts }
export function resourcesCheck(dir) {
  const problems = [];
  if (!fs.existsSync(dir)) return { problems: [`resource folder not found: ${path.basename(dir)}`], files: 0, texts: 0 };
  const files = walk(dir).map((p) => path.relative(dir, p).split(path.sep).join('/'));
  if (files.length === 0) problems.push('the resource folder holds no file (an empty set is never a pass)'); // cond:res-empty
  if (!files.includes('META-INF/mods.toml')) problems.push('META-INF/mods.toml is missing'); // cond:res-modstoml
  if (files.some((f) => /(^|\/)neoforge\.mods\.toml$/.test(f))) problems.push('a neoforge.mods.toml is left (it must be META-INF/mods.toml)'); // cond:res-neoforge-file
  let texts = 0;
  for (const f of files) {
    if (SINGULAR.test(f)) problems.push(`${f}: a singular datapack folder`); // cond:res-singular
    if (!TEXT_EXT.test(f)) continue;
    texts++;
    if (/neoforge:/i.test(fs.readFileSync(path.join(dir, f), 'utf8'))) problems.push(`${f}: a neoforge: key or id`); // cond:res-key
  }
  return { problems, files: files.length, texts };
}

function control() {
  const cases = [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-ctl-'));
  const g = (args) => spawnSync('git', ['-c', 'user.name=audit', '-c', 'user.email=audit@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: tmp, encoding: 'utf8' });
  const put = (rel, text) => { const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  const A = 'main/java/x/A.java', J = 'main/resources/data/x/recipe/r.json';
  try {
    const table = loadTable(TABLE);
    const orig = 'package x;\n\nimport net.minecraft.resources.ResourceLocation;\n\nclass A {\n    ResourceLocation id = ResourceLocation.fromNamespaceAndPath("x", "y");\n    int other = 1;\n}\n';
    const swept = rewriteSource(orig, table).out;
    put(`src/${A}`, orig); put(`src/${J}`, '{"a":1}\n'); put('src/main/java/x/Same.java', 'package x;\nclass Same {}\n');
    g(['init', '-q']); g(['add', '-A']); g(['commit', '-q', '-m', 'upstream']);
    const rev = g(['rev-parse', 'HEAD']).stdout.trim();
    const reset = () => { fs.rmSync(path.join(tmp, 'forge'), { recursive: true, force: true }); put(`forge/src/${A}`, swept); put(`forge/src/${J}`, '{"a":1}\n'); put('forge/src/main/java/x/Same.java', 'package x;\nclass Same {}\n'); };
    const run = (opts = { requireClean: false }) => { try { return audit(tmp, rev, opts); } catch (e) { return { problems: [`CRASH ${String(e.message).split('\n')[0]}`], javaChanged: 0 }; } };
    reset();
    const clean = run();
    cases.push(['a file swept by the rules passes (an import, a K4 constant) and unchanged files pass', swept !== orig && clean.problems.length === 0 && clean.javaChanged === 1]);
    reset(); put(`forge/src/${A}`, swept.replace('int other = 1;', 'int other = 2;'));
    cases.push(['one changed non-import line fails the audit', run().problems.some((p) => p.includes('differs from what the rules produce') && p.includes('int other'))]);
    reset(); put(`forge/src/${A}`, swept + '// extra\n');
    cases.push(['one added line (a comment) fails the audit, with the refusal naming that line', run().problems.some((p) => p.includes('differs from what the rules produce') && p.includes('// extra'))]);
    reset(); put(`forge/src/${A}`, swept.replace(/^.*Ids\.of.*\n/m, ''));
    cases.push(['deleting the line the rules rewrote (the K4 constant) fails the audit', run().problems.some((p) => p.includes('differs from what the rules produce'))]);
    reset(); put(`forge/src/${A}`, swept.replace(/^(.*Ids\.of.*\n)/m, '$1$1'));
    cases.push(['duplicating a rewritten line fails the audit', run().problems.some((p) => p.includes('differs from what the rules produce'))]);
    reset(); put(`forge/src/${A}`, swept.replace(/^(.*Ids\.of.*\n)(.*int other.*\n)/m, '$2$1'));
    cases.push(['moving a rewritten line fails the audit', run().problems.some((p) => p.includes('differs from what the rules produce'))]);
    reset(); g(['add', '-A']); g(['commit', '-q', '-m', 'swept']);
    const committed = run({ requireClean: true });
    put(`forge/src/${A}`, swept + '// later\n');
    const dirtyRun = run({ requireClean: true });
    cases.push(['with the tree clean the committed sweep passes, and an uncommitted edit under forge/src makes the audit refuse (it judges HEAD)', committed.problems.length === 0 && dirtyRun.problems.some((p) => p.includes('uncommitted changes'))]);
    reset(); put('forge/src/main/java/x/New.java', 'package x;\nclass New {}\n');
    cases.push(['a file upstream does not have fails the audit', run().problems.some((p) => p.includes('New.java') && p.includes('added'))]);
    reset(); put(`forge/src/${J}`, '{"a":2}\n');
    cases.push(['a changed resource line fails the audit', run().problems.some((p) => p.includes('r.json') && p.includes('non-Java'))]);
    reset(); fs.rmSync(path.join(tmp, 'forge', 'src', 'main', 'java', 'x', 'Same.java'));
    cases.push(['a deleted upstream file fails the audit', run().problems.some((p) => p.includes('Same.java') && p.includes('gone'))]);
    // G1's check (rewrite.mjs <dir> --check): a file still holding a K4 constant is pending (exit 1), the swept file is not (exit 0)
    const chk = (text) => { const d = path.join(tmp, 'g1'); fs.rmSync(d, { recursive: true, force: true }); put('g1/A.java', text); const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'port-helper', 'rewrite', 'rewrite.mjs'), d, '--check'], { encoding: 'utf8' }); return { status: r.status, text: r.stdout || '' }; };
    const pend = chk(orig), done = chk(swept);
    cases.push(['rewrite.mjs --check (T7 G1) exits 1 on a file with a pending K4 constant and 0, printing "0/1 files changed; K1 0, K3 0, K4 0", on the swept file', pend.status === 1 && done.status === 0 && done.text.includes('0/1 files changed; K1 0, K3 0, K4 0')]);
    // resources
    const rd = path.join(tmp, 'res');
    const mkres = (extra = {}, omit = []) => { fs.rmSync(rd, { recursive: true, force: true }); fs.mkdirSync(rd, { recursive: true }); const base = { 'META-INF/mods.toml': 'modLoader="javafml"\n', 'assets/x/lang/en_us.json': '{}\n', ...extra }; for (const [f, t] of Object.entries(base)) if (!omit.includes(f)) put(`res/${f}`, t); return resourcesCheck(rd); };
    const okRes = mkres();
    cases.push(['a clean hand-made resource folder passes and reports what it checked', okRes.problems.length === 0 && okRes.files === 2 && okRes.texts === 2]);
    const emptyRes = (() => { fs.rmSync(rd, { recursive: true, force: true }); fs.mkdirSync(rd); return resourcesCheck(rd); })();
    cases.push(['a resource folder with no file fails (never a pass on an empty set), and so does one with no META-INF/mods.toml', emptyRes.problems.some((x) => x.includes('empty set')) && mkres({}, ['META-INF/mods.toml']).problems.some((x) => x.includes('mods.toml is missing'))]);
    cases.push(['a neoforge.mods.toml left beside it fails', mkres({ 'META-INF/neoforge.mods.toml': 'x\n' }).problems.some((x) => x.includes('neoforge.mods.toml'))]);
    cases.push(['a singular datapack folder fails', mkres({ 'data/x/recipe/r.json': '{}\n' }).problems.some((x) => x.includes('singular datapack folder'))]);
    cases.push(['a neoforge: key in a JSON file fails', mkres({ 'assets/x/models/m.json': '{"neoforge:conditions":[]}\n' }).problems.some((x) => x.includes('m.json') && x.includes('neoforge:'))]);
    reset();
    cases.push(['an unknown revision fails the audit', audit(tmp, '0000000000000000000000000000000000000000').problems.length > 0]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  let pass = 0;
  for (const [n, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (ok) pass++; }
  console.log(pass === cases.length ? `CONTROL OK audit ${pass}/${cases.length}` : `CONTROL FAILED audit ${pass}/${cases.length}`);
  return pass === cases.length ? 0 : 1;
}

const argv = process.argv.slice(2);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (argv.includes('--control')) process.exit(control());
  if (argv[0] === '--resources' && argv.length === 2) {
    const r = resourcesCheck(path.resolve(argv[1]));
    for (const p of r.problems.slice(0, 50)) console.log(`REFUSED ${p}`);
    console.log(r.problems.length ? `RESOURCES FAILED ${r.problems.length} refusal(s)` : `RESOURCES OK ${r.files} files, ${r.texts} text files read: META-INF/mods.toml present, no neoforge.mods.toml, no neoforge: key, no singular datapack folder`);
    process.exit(r.problems.length ? 1 : 0);
  }
  if (argv.length !== 1 || argv[0].startsWith('--')) { console.error('usage: node port/tasks/T7-helper-sweep/audit.mjs <rev> | --control'); process.exit(2); }
  const r = audit(process.cwd(), argv[0]);
  for (const p of r.problems.slice(0, 50)) console.log(`REFUSED ${p}`);
  if (r.problems.length > 50) console.log(`... ${r.problems.length - 50} more`);
  console.log(r.problems.length ? `AUDIT FAILED ${r.problems.length} refusal(s)` : `AUDIT OK ${r.files} files, ${r.javaChanged} Java files changed, ${r.lines} changed lines, every one produced by the rules`);
  process.exit(r.problems.length ? 1 : 0);
}
