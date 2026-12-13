// Import and constant rewrite script (T2): rules K1 (imports Seam Kit stands in for), K3 (vanilla stream-codec constants) and K4
// (ResourceLocation factories). A DRY RUN by default: it prints a diff and changes nothing until --apply.
//
//   node tools/port-helper/rewrite/rewrite.mjs <file-or-dir...> [--apply] [--check] [--table <file>]
//   node tools/port-helper/rewrite/rewrite.mjs --golden <apishape-dir> [--orig <upstream-clone>]     (G1)
//   node tools/port-helper/rewrite/rewrite.mjs --check-table <seamkit-common jar> [--delta <API-DELTA.md>]   (G2)
//   node tools/port-helper/rewrite/rewrite.mjs --gen-table <seamkit-common jar> [--write]
//   node tools/port-helper/rewrite/rewrite.mjs --control | --selftest                               (G3)
//
// --selftest cases (each plants a fault that must be caught): the control catches a dry run that writes, a rewrite of Deque#getFirst, a rewrite
// of a non-K import, a skipped BlockPos.STREAM_CODEC; the real script passes the control; a second --apply changes nothing; constants in strings and
// comments are left alone; a fully qualified K1 name, a nested-type wildcard and a static ResourceLocation wildcard are reported; a leading BOM
// survives --apply; a line-broken constant and a nested K1 import are rewritten; a whitespace-split import, a method reference and fully qualified
// forms are reported; a non-UTF-8 file is left alone; --check-table fails on a missing class and on a missing K1 class; the golden test fails on a
// wrong K3 line, a missing import, an extra import, a copy relabelled a support stub, and a wrong K4 line.
//
// Out of scope on purpose (other rules, other tasks): K2 `stack.get(T)` -> `Components.get(stack, T)`, K7 payload registration, K8 implicit
// components. The golden test therefore leaves the `Components`, `SeamImplicitComponents` and `Payloads` import lines out of its comparison.
// Output never holds an absolute path: files print relative to the path given. Exit codes: 0 ok, 1 a check failed or (with --check) a change is pending, 2 usage.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mask } from './java.mjs';
import { rewriteSource } from './engine.mjs';
import { unifiedDiff } from './diff.mjs';
import { generateTable, loadTable, tableText, checkTable } from './table.mjs';
import { tmpDir, rmDir, UPSTREAM_BASE } from '../../infra/lib.mjs';

// One line per case, then `CONTROL OK <label>n/n` (label optional) or `CONTROL FAILED ...`; returns 0 when every case passed.
function reportControl(label, cases, expected = cases.length, log = console.log) {
  let pass = 0;
  for (const [name, ok] of cases) { log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (ok) pass++; }
  const good = pass === cases.length && cases.length === expected;
  log(`CONTROL ${good ? 'OK' : 'FAILED'} ${label ? `${label} ` : ''}${pass}/${cases.length}`);
  return good ? 0 : 1;
}

const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const readText = (f) => UTF8.decode(fs.readFileSync(f));
const HERE = path.dirname(fileURLToPath(import.meta.url));
const TABLE_FILE = path.join(HERE, 'mapping-table.json');
const GOLDEN_SKIP = new Set(['Components', 'SeamImplicitComponents', 'Payloads']);

function walk(p, out = []) {
  const st = fs.statSync(p);
  if (st.isFile()) { if (p.endsWith('.java')) out.push(p); return out; }
  for (const e of fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name === '.git' || e.name === 'build' || e.name === 'node_modules') continue;
    walk(path.join(p, e.name), out);
  }
  return out;
}

function parseArgs(argv) {
  const a = { paths: [], flags: new Set(), opt: {} };
  const withValue = new Set(['--table', '--golden', '--orig', '--check-table', '--gen-table', '--delta']);
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (withValue.has(t)) { if (i + 1 >= argv.length) throw new Error(`${t} needs a value`); a.opt[t.slice(2)] = argv[++i]; }
    else if (t.startsWith('--')) a.flags.add(t.slice(2));
    else a.paths.push(t);
  }
  return a;
}

// ---- rewrite a tree ----
function runRewrite(a, log) {
  if (!a.paths.length) { log('usage: rewrite.mjs <file-or-dir...> [--apply] [--check]'); return 2; }
  const table = loadTable(a.opt.table || TABLE_FILE);
  const apply = a.flags.has('apply');
  let files = 0, changed = 0, k1 = 0, k3 = 0, k4 = 0, warns = 0;
  for (const root of a.paths) {
    if (!fs.existsSync(root)) { log(`not found: ${path.basename(root)}`); return 2; }
    const base = fs.statSync(root).isDirectory() ? root : path.dirname(root);
    const label = (f) => (path.isAbsolute(root) ? path.relative(base, f) : path.join(root, path.relative(base, f))).split(path.sep).join('/');
    for (const f of walk(root)) {
      files++;
      let src;
      try { src = readText(f); } catch { log(`WARN ${label(f)}: not valid UTF-8, left alone`); warns++; continue; }
      const r = rewriteSource(src, table);
      for (const w of r.warnings) { log(`WARN ${label(f)}: ${w}`); warns++; }
      if (r.out === src) continue;
      changed++; k1 += r.changes.K1; k3 += r.changes.K3; k4 += r.changes.K4;
      log(unifiedDiff(label(f), src, r.out));
      if (apply) { const tmp = `${f}.rewrite-tmp`; fs.writeFileSync(tmp, r.out); fs.renameSync(tmp, f); }
    }
  }
  log(`${apply ? 'APPLIED' : 'DRY RUN (nothing written; --apply writes)'}: ${changed}/${files} files changed; K1 ${k1}, K3 ${k3}, K4 ${k4}; ${warns} warnings`);
  return !apply && a.flags.has('check') && changed ? 1 : 0;
}

// ---- G1: golden test ----
function normLine(l) { return l.replace(/\s*\/\/\s*API-DIFF.*$/, '').replace(/\s+/g, ' ').trim(); }
const seamImports = (text) => new Set([...text.matchAll(/^import (?:static )?(io\.github\.livingtablectrl\.seamkit\.[\w.]+);/gm)].map((m) => m[1]).filter((n) => !GOLDEN_SKIP.has(n.slice(n.lastIndexOf('.') + 1))));

function runGolden(a, log) {
  const dir = a.opt.golden;
  const clone = a.opt.orig || '../../../repos/bibliocraft-legacy';
  if (!fs.existsSync(dir)) { log('golden directory not found'); return 2; }
  if (!fs.existsSync(clone)) { log('upstream clone not found (--orig)'); return 2; }
  const table = loadTable(a.opt.table || TABLE_FILE);
  const files = walk(dir);
  let ok = 0, stubs = 0;
  const skipped = {};
  for (const t of [...table.k1.values(), ...table.helper.values()]) if (GOLDEN_SKIP.has(t.slice(t.lastIndexOf('.') + 1))) { log(`GOLDEN FAILED the excluded name ${t} is a table target`); return 1; }
  const fail = (rel, msg) => log(`GOLDEN FAIL ${rel}: ${msg}`);
  for (const f of files) {
    const rel = path.relative(dir, f).split(path.sep).join('/');
    let copy;
    try { copy = readText(f); } catch { fail(rel, 'not valid UTF-8'); continue; }
    if (/API-shape support stub/.test(copy.slice(0, 400))) {
      if (/Source:|Copy:|seamkit\./.test(copy)) { fail(rel, 'labelled a support stub but holds a source/copy header or a Seam Kit import'); continue; }
      stubs++; continue;
    }
    const head = /commit\s+([0-9a-f]{40}),\s+file\s+(\S+)\s*\r?\n\s*\*\s+(\S+)/.exec(copy);
    const kind = /Copy:\s+(full|excerpt)/.exec(copy);
    if (!head || !kind) { fail(rel, 'no source header'); continue; }
    if (head[1] !== UPSTREAM_BASE) { fail(rel, 'header commit is not the upstream base'); continue; }
    let orig;
    try { orig = execFileSync('git', ['-C', clone, 'show', `${head[1]}:${head[2]}${head[3]}`], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch { fail(rel, 'original not found in the clone'); continue; }
    const r = rewriteSource(orig, table);
    const full = kind[1] === 'full';
    const problems = [];
    // Seam Kit import lines
    // Equal for a full copy; an excerpt is compared on the names its kept code uses (it drops the rest).
    const body = mask(copy).replace(/^[ \t]*import[^;]*;/gm, '');
    const want = seamImports(copy);
    const got = new Set([...seamImports(r.out)].filter((n) => full || new RegExp(`(?<![\\w$])${n.slice(n.lastIndexOf('.') + 1)}(?![\\w$])`).test(body)));
    for (const i of want) if (!got.has(i)) problems.push(`import missing from the script's output: ${i}`);
    for (const i of got) if (!want.has(i)) problems.push(`import the copy does not have: ${i}`);
    for (const m of copy.matchAll(/^import (?:static )?io\.github\.livingtablectrl\.seamkit\.[\w.]+\.(\w+);/gm)) if (GOLDEN_SKIP.has(m[1])) skipped[m[1]] = (skipped[m[1]] || 0) + 1;
    // K3/K4 lines: copy lines carrying an API-DIFF marker that names a K3/K4 construct
    const kMarker = /API-DIFF:\s*`(?:\w+\.(?:STREAM_CODEC|OPTIONAL_STREAM_CODEC|CONTENTS_STREAM_CODEC)|Style\.Serializer\.(?:TRUSTED_STREAM_CODEC|CODEC)|ComponentSerialization\.STREAM_CODEC|ResourceLocation\.(?:fromNamespaceAndPath|parse|withDefaultNamespace))/;
    const wantK = new Set(copy.split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l) && (kMarker.test(l) || (/(SeamCodecs\.|Ids\.|Ingredient::fromNetwork)/.test(l) && !/^\s*import /.test(l)))).map(normLine));
    const gotK = new Set([...r.kLines].map(normLine));
    for (const l of wantK) if (!gotK.has(l)) problems.push(`K line missing from the script's output: ${l}`);
    if (full) {
      const copyLines = new Set(copy.split(/\r?\n/).map(normLine));
      for (const l of gotK) if (!copyLines.has(l)) problems.push(`K line the copy does not have: ${l}`);
    }
    if (problems.length) for (const p of problems) fail(rel, p); else ok++;
  }
  const copies = files.length - stubs;
  if (ok === copies && copies > 0) { log(`GOLDEN OK ${ok}/${copies} files (${stubs} support stubs, which are not copies, skipped; excluded import lines: ${Object.entries(skipped).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'})`); return 0; }
  log(`GOLDEN FAILED ${ok}/${copies} files`);
  return 1;
}

// ---- G2: the table ----
function runCheckTable(a, log) {
  const delta = a.opt.delta || 'port/API-DELTA.md';
  if (!fs.existsSync(a.opt['check-table'])) { log('jar not found'); return 2; }
  const problems = checkTable(a.opt['check-table'], a.opt.table || TABLE_FILE, delta);
  for (const p of problems) log(`TABLE FAIL ${p}`);
  if (problems.length) return 1;
  log('TABLE OK');
  return 0;
}

function runGenTable(a, log) {
  const text = tableText(generateTable(a.opt['gen-table']));
  if (a.flags.has('write')) { fs.writeFileSync(a.opt.table || TABLE_FILE, text); log('table written'); } else log(text.trimEnd());
  return 0;
}

// ---- G3: planted faults ----
const PLANT = `package demo;

import com.example.other.Thing;
import java.util.Deque;
import net.minecraft.core.BlockPos;
import net.minecraft.network.codec.StreamCodec;

class Planted {
    Object f(Deque<String> d) {
        String first = d.getFirst();
        Object codec = BlockPos.STREAM_CODEC;
        return first + codec;
    }
}
`;
const hashTree = (dir) => {
  const out = [];
  const go = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { out.push(`D ${path.relative(dir, p)}`); go(p); } else out.push(`F ${path.relative(dir, p)} ${crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')}`);
  } };
  go(dir);
  return out.join('\n');
};
function plantTree(root) {
  fs.mkdirSync(path.join(root, 'a', 'b'), { recursive: true });
  fs.writeFileSync(path.join(root, 'a', 'Planted.java'), PLANT);
  fs.writeFileSync(path.join(root, 'a', 'b', 'Other.java'), PLANT.replace('Planted', 'Other').replace(/\n/g, '\r\n'));
  fs.writeFileSync(path.join(root, 'a', 'notes.txt'), 'BlockPos.STREAM_CODEC stays in a text file\n');
}

// `impl(args)` -> { code, text }: the real script, or a faulty stand-in in --selftest.
function realImpl(args) { const lines = []; const code = main(args, (l) => lines.push(l)); return { code, text: lines.join('\n') }; }

function controlCases(impl) {
  const root = tmpDir('rewrite-control');
  try {
    plantTree(root);
    const before = hashTree(root);
    const dry = impl([root]);
    const c1 = hashTree(root) === before && /BlockPos\.STREAM_CODEC/.test(dry.text) && /SeamCodecs\.BLOCK_POS/.test(dry.text);
    const ap = impl([root, '--apply']);
    const planted = fs.readFileSync(path.join(root, 'a', 'Planted.java'), 'utf8');
    const other = fs.readFileSync(path.join(root, 'a', 'b', 'Other.java'), 'utf8');
    const c2 = ap.code === 0 && planted.includes('String first = d.getFirst();') && planted.includes('import com.example.other.Thing;') && planted.includes('import java.util.Deque;')
      && /import io\.github\.livingtablectrl\.seamkit\.codec\.StreamCodec;/.test(planted) && fs.readFileSync(path.join(root, 'a', 'notes.txt'), 'utf8').includes('BlockPos.STREAM_CODEC');
    const c3 = planted.includes('Object codec = SeamCodecs.BLOCK_POS;') && !planted.includes('BlockPos.STREAM_CODEC') && /import io\.github\.livingtablectrl\.seamkit\.codec\.SeamCodecs;/.test(planted)
      && other.includes('\r\n') && !/[^\r]\n/.test(other) && other.includes('SeamCodecs.BLOCK_POS');
    return [
      ['a dry run leaves the temp tree byte-identical (and prints the planned diff)', c1],
      ['a planted Deque#getFirst line and a planted non-K import are left alone, K1 import rewritten', c2],
      ['a planted BlockPos.STREAM_CODEC is rewritten (SeamCodecs.BLOCK_POS import added, CRLF kept)', c3],
    ];
  } finally { rmDir(root); }
}

// ---- --selftest: the control's assertions and the checks themselves must be able to fail ----
function selftest(log, a) {
  const wrap = (mut) => (args) => { const r = realImpl(args); mut(args, r); return r; };
  const cases = [];
  // faulty stand-ins: each must make exactly the control case it targets fail
  const writes = (args) => realImpl([...args.filter((x) => x !== '--apply'), '--apply']);
  cases.push(['control catches a dry run that writes', !controlCases(writes)[0][1]]);
  const munge = (re, to) => wrap((args) => { if (args.includes('--apply')) for (const f of walk(args[0])) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(re, to)); });
  cases.push(['control catches a rewrite of Deque#getFirst', !controlCases(munge(/d\.getFirst\(\)/, 'd.peekFirst()'))[1][1]]);
  cases.push(['control catches a rewrite of a non-K import', !controlCases(munge(/import com\.example\.other\.Thing;/, 'import io.github.livingtablectrl.seamkit.other.Thing;'))[1][1]]);
  cases.push(['control catches a skipped BlockPos.STREAM_CODEC', !controlCases(munge(/SeamCodecs\.BLOCK_POS/g, 'BlockPos.STREAM_CODEC'))[2][1]]);
  cases.push(['the real script passes the control', controlCases(realImpl).every(([, ok]) => ok)]);
  // idempotence: a second apply changes nothing
  { const root = tmpDir('rewrite-idem'); try { plantTree(root); realImpl([root, '--apply']); const h = hashTree(root); realImpl([root, '--apply']); cases.push(['a second --apply changes nothing', hashTree(root) === h]); } finally { rmDir(root); } }
  // comments and strings are not code
  { const root = tmpDir('rewrite-mask'); try {
      fs.writeFileSync(path.join(root, 'M.java'), 'package d;\nimport net.minecraft.core.BlockPos;\nclass M { String s = "BlockPos.STREAM_CODEC"; // BlockPos.STREAM_CODEC\n /* BlockPos.STREAM_CODEC */ }\n');
      const h = hashTree(root); const r = realImpl([root, '--apply']); cases.push(['constants inside strings and comments are left alone', hashTree(root) === h && r.code === 0]);
    } finally { rmDir(root); } }
  // fully qualified K1 name, nested/static wildcards, and a BOM
  { const root = tmpDir('rewrite-forms2'); try {
      const p = path.join(root, 'G.java'); fs.writeFileSync(p, 'package d;\nimport net.minecraft.network.protocol.common.custom.CustomPacketPayload.*;\nimport static net.minecraft.resources.ResourceLocation.*;\nclass G { Object a = net.minecraft.network.codec.StreamCodec.unit(null); }\n');
      const r = realImpl([root, '--apply']);
      cases.push(['a fully qualified K1 name, a nested-type wildcard and a static wildcard of ResourceLocation are reported', /fully qualified StreamCodec \(K1\)/.test(r.text) && /nested types of CustomPacketPayload/.test(r.text) && /static import of ResourceLocation factories/.test(r.text)]);
      const b = path.join(root, 'B.java'); const bom = Buffer.from('\uFEFFpackage d;\nimport net.minecraft.core.BlockPos;\nclass B { Object c = BlockPos.STREAM_CODEC; }\n');
      fs.writeFileSync(b, bom); realImpl([root, '--apply']); const back = fs.readFileSync(b);
      cases.push(['a leading BOM survives --apply', back[0] === 0xEF && back[1] === 0xBB && back.includes('SeamCodecs.BLOCK_POS')]);
    } finally { rmDir(root); } }
  // line-broken constants, nested imports, and forms that must be reported, not silently skipped
  { const root = tmpDir('rewrite-forms'); try {
      const p = path.join(root, 'F.java');
      fs.writeFileSync(p, 'package d;\nimport net.minecraft.core.BlockPos;\nimport net.minecraft.network.protocol.common.custom.CustomPacketPayload.Type;\nimport net.minecraft.network.codec\n    .StreamCodec;\nimport net.minecraft.resources.ResourceLocation;\nclass F { Object a = BlockPos\n   .STREAM_CODEC; Object b = ResourceLocation::parse; Object c = net.minecraft.resources.ResourceLocation.parse("x"); Object d = net.minecraft.core.BlockPos.STREAM_CODEC; }\n');
      const r = realImpl([root, '--apply']); const t = fs.readFileSync(p, 'utf8');
      cases.push(['a line-broken BlockPos.STREAM_CODEC and a nested K1 import are rewritten', /SeamCodecs\.BLOCK_POS; Object b/.test(t.replace(/\s+/g, ' ').replace('= SeamCodecs.BLOCK_POS;', '= SeamCodecs.BLOCK_POS; Object b')) && t.includes('seamkit.network.CustomPacketPayload.Type;')]);
      cases.push(['a whitespace-split import, a method reference and fully qualified forms are reported, not rewritten', /whitespace or a comment/.test(r.text) && /method reference/.test(r.text) && /fully qualified ResourceLocation factory/.test(r.text) && /fully qualified BlockPos constant/.test(r.text) && t.includes('net.minecraft.network.codec\n    .StreamCodec;')]);
      const bad = path.join(root, 'Bad.java'); fs.writeFileSync(bad, Buffer.from([0x63, 0x6c, 0x61, 0x73, 0x73, 0x20, 0xff, 0xfe]));
      const h = hashTree(root); const r2 = realImpl([root, '--apply']);
      cases.push(['a file that is not valid UTF-8 is left alone', /not valid UTF-8/.test(r2.text) && fs.readFileSync(bad).equals(Buffer.from([0x63, 0x6c, 0x61, 0x73, 0x73, 0x20, 0xff, 0xfe]))]);
    } finally { rmDir(root); } }
  // golden and table checks can fail
  const real = path.join(HERE, 'mapping-table.json');
  { const root = tmpDir('rewrite-table'); try {
      const bad = JSON.parse(fs.readFileSync(real, 'utf8')); bad.k1[0].to += 'Missing';
      const f = path.join(root, 't.json'); fs.writeFileSync(f, JSON.stringify(bad, null, 2) + '\n');
      const jar = process.env.REWRITE_SELFTEST_JAR || 'libs/seamkit-common-0.1.0+1.20.1.jar';
      cases.push(['--check-table fails on a table naming a class the jar lacks', realImpl(['--check-table', jar, '--table', f]).code === 1]);
      const drop = JSON.parse(fs.readFileSync(real, 'utf8')); drop.k1 = drop.k1.filter((e) => !e.from.endsWith('.StreamCodec'));
      fs.writeFileSync(f, JSON.stringify(drop, null, 2) + '\n');
      cases.push(['--check-table fails when a K1 class of the API delta is missing', realImpl(['--check-table', jar, '--table', f]).code === 1]);
    } finally { rmDir(root); } }
  // the golden test can fail: a planted fault in a copy of the golden directory
  if (a.opt.golden) {
    const mutate = (name, fn) => {
      const root = tmpDir('rewrite-golden');
      try {
        fs.cpSync(a.opt.golden, root, { recursive: true });
        const hit = walk(root).find((f) => fn(f));
        const res = hit ? realImpl(['--golden', root, ...(a.opt.orig ? ['--orig', a.opt.orig] : [])]) : { code: 0 };
        cases.push([name, !!hit && res.code === 1 && /GOLDEN FAIL \S+\.java: /.test(res.text || '')]);
      } finally { rmDir(root); }
    };
    const edit = (re, to, excerptOk = false) => (f) => { const t = fs.readFileSync(f, 'utf8'); if (!re.test(t) || (!excerptOk && /Copy:\s+excerpt/.test(t))) return false; fs.writeFileSync(f, t.replace(re, to)); return true; };
    mutate('golden fails when a K3 line of a copy is wrong', edit(/SeamCodecs\.BLOCK_POS/, 'SeamCodecs.GLOBAL_POS'));
    mutate('golden fails when a Seam Kit import of a copy is missing', edit(/^import io\.github\.livingtablectrl\.seamkit\.codec\.ByteBufCodecs;\r?\n/m, ''));
    mutate('golden fails when a copy has a Seam Kit import the script does not produce', edit(/^(import io\.github\.livingtablectrl\.seamkit\.codec\.StreamCodec;)/m, '$1\nimport io.github.livingtablectrl.seamkit.codec.StreamDecoder;'));
    mutate('golden fails when a copy is relabelled a support stub', (f) => { const t = fs.readFileSync(f, 'utf8'); if (!/Copy:\s+full/.test(t)) return false; fs.writeFileSync(f, t.replace('/*', '/* API-shape support stub')); return true; });
    mutate('golden fails when a K4 line of a copy is wrong', edit(/Ids\.of\(/, 'Ids.parse(', true));
  }
  log(`(selftest, ${cases.length} cases)`);
  return reportControl('selftest', cases, cases.length, log);
}

function scrub(t) {
  let out = String(t);
  for (const [p, name] of [[os.tmpdir(), '<tmp>'], [os.homedir(), '<home>'], [process.cwd(), '<cwd>']]) for (const v of new Set([p, p.replace(/\\/g, '/')])) if (v.length > 3) out = out.split(v).join(name);
  return out;
}

export function main(argv, log = console.log) {
  let a;
  try { a = parseArgs(argv); } catch (e) { log(e.message); return 2; }
  try {
    if (a.flags.has('control')) return reportControl('', controlCases(realImpl), 3, log);
    if (a.flags.has('selftest')) return selftest(log, a);
    if (a.opt.golden) return runGolden(a, log);
    if (a.opt['check-table']) return runCheckTable(a, log);
    if (a.opt['gen-table']) return runGenTable(a, log);
    return runRewrite(a, log);
  } catch (e) { log(`ERROR ${scrub(e.message)}`); return 2; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
