// T6 generated: the port's generated data is the 1.21.1 original's (git 52b2346 src/main/generated) in 1.20.1 shape, and tag-map.json is complete.
//   node tools/port-helper/compare/generated.mjs --check-map [--expect-generated-tags N] [--expect-code-constants M]
//   node tools/port-helper/compare/generated.mjs --compare <dir>        e.g. forge/src/main/generated -> GENERATED MATCH <n> files
//   node tools/port-helper/compare/generated.mjs --plant <dir>          two planted faults on a temp copy -> PLANTED CAUGHT 2/2
//   node tools/port-helper/compare/generated.mjs --control              the selftest cases (a changed blockstate variant, an unmapped c: tag)
//
// --compare rewrites ONLY the upstream side into the expected 1.20.1 form and then requires the port to equal it exactly:
//   plural folders (recipes, loot_tables, advancements, tags/items|blocks|fluids; tags/enchantment stays singular),
//   `c:` tag ids through tag-map.json (a `mapped` tag is replaced by its target; `shipped` and `composite` tags keep their `c:` id),
//   recipe result `id` -> `item`, advancement item predicate string -> one-element list,
//   `neoforge:` -> `forge:` (keys and type ids), `minecraft:copy_components` -> `seamkit:copy_components`.
// Files in generated-drops.json are not expected in the port. Blockstates, models and every non-JSON file must be byte-equal (LF-normalised).
// A 1.21 shape that is not listed here (for example `data_components` of the printing-table recipes) is reported as a difference: the owner of
// the datagen task asks the coordinator to extend this list; it is never edited to fit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs, repoRoot, reportControl, rmDir, tmpDir, upstreamView } from './lib.mjs';
import { codeConstants, generatedCTags } from './tagsrc.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TAGMAP = path.join(HERE, 'tag-map.json');
const DROPS = path.join(HERE, 'generated-drops.json');
const FIX = path.join(HERE, '..', '..', 'gametest', 'fixtures');
const GEN = 'src/main/generated/';

const loadJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ---- tag map ------------------------------------------------------------------------------------------------------------
export function checkMap({ tagMap = loadJson(TAGMAP), gen = generatedCTags(), consts = codeConstants(), expectTags, expectConsts, f121, f120 } = {}) {
  const lines = [];
  f121 ||= loadJson(path.join(FIX, 'tags-1.21.1.json')).tags;
  f120 ||= loadJson(path.join(FIX, 'tags-1.20.1.json')).tags;
  if (expectTags !== undefined && gen.length !== expectTags) lines.push(`COUNT generated c: tags measured ${gen.length}, expected ${expectTags}`);
  if (expectConsts !== undefined && consts.length !== expectConsts) lines.push(`COUNT Tags constants measured ${consts.length}, expected ${expectConsts}`);
  const constMap = tagMap.constants || {};
  for (const c of consts) if (!constMap[c]) lines.push(`UNMAPPED-CONSTANT ${c} has no entry in tag-map.json constants`);
  for (const c of Object.keys(constMap)) if (!consts.includes(c)) lines.push(`STALE-CONSTANT ${c} is not a Tags constant of the upstream code`);
  const need = new Set([...gen, ...consts.filter((c) => constMap[c]).map((c) => constMap[c])]);
  const have = new Set(Object.keys(tagMap.tags || {}));
  for (const t of need) if (!have.has(t)) lines.push(`UNMAPPED-TAG ${t}`);
  for (const t of have) if (!need.has(t)) lines.push(`STALE-TAG ${t}`);
  let exact = 0, ruled = 0, done = 0;
  for (const t of need) {
    const e = tagMap.tags[t];
    if (!e) continue;
    const a = f121[t], b = f120[t];
    if (!['mapped', 'shipped', 'composite'].includes(e.mode)) { lines.push(`BAD-MODE ${t}: ${e.mode}`); continue; }
    if (!a || !b) { lines.push(`NO-FIXTURE ${t}`); continue; }
    let equal, why;
    if (b.shipped) { equal = b.dropped.length === 0; why = equal ? '' : `1.21-only items ${b.dropped.join(',')}`; if (e.mode !== 'shipped') lines.push(`MODE-MISMATCH ${t}`); }
    else {
      if (!b.present) { lines.push(`TARGET-MISSING ${t}: ${e.target || (e.parts || []).join(' ')} is not in the 1.20.1 data`); continue; }
      equal = !b.missing_in_1201.length && !b.missing_not_in_1201.length && !b.extra_in_1201.length;
      why = `missing(exist in 1.20.1) ${b.missing_in_1201.join(',') || '-'}; missing(1.21-only) ${b.missing_not_in_1201.join(',') || '-'}; extra ${b.extra_in_1201.join(',') || '-'}`;
    }
    if (typeof e.equal !== 'boolean') { lines.push(`NO-EQUAL-FLAG ${t}: entry must record "equal": true|false`); continue; }
    if (e.equal !== equal) { lines.push(`EQUAL-FLAG-WRONG ${t}: recorded ${e.equal}, measured ${equal} (${why})`); continue; }
    if (equal) exact++;
    else {
      const r = e.ruling || {};
      if (!r.advisor || r.advisor.length < 10 || !r.coordinator || r.coordinator.length < 10) { lines.push(`NO-RULING ${t}: differs (${why}); needs "ruling": {"advisor","coordinator"}`); continue; }
      ruled++;
    }
    done++;
  }
  return { lines, total: need.size, done, exact, ruled };
}

// ---- upstream -> 1.20.1 shape -------------------------------------------------------------------------------------------
const FOLDER = { recipe: 'recipes', loot_table: 'loot_tables', advancement: 'advancements' };
const TAGFOLDER = { item: 'items', block: 'blocks', fluid: 'fluids' };

export function mapPath(rel) {
  const m = /^data\/([^/]+)\/(.+)$/.exec(rel);
  if (!m) return rel;
  const parts = m[2].split('/');
  if (FOLDER[parts[0]]) parts[0] = FOLDER[parts[0]];
  else if (parts[0] === 'tags' && TAGFOLDER[parts[1]]) parts[1] = TAGFOLDER[parts[1]];
  return `data/${m[1]}/${parts.join('/')}`;
}

export function rewriteJson(v, tagMap, key = '') {
  const ref = (s) => {
    const m = /^(#?)(c:[a-z0-9_/]+)$/.exec(s);
    if (!m) return s;
    const e = tagMap.tags[m[2]];
    return e && e.mode === 'mapped' ? `${m[1]}${e.target}` : s;
  };
  if (Array.isArray(v)) return v.map((x) => rewriteJson(x, tagMap, key));
  if (typeof v === 'string') {
    if (v === 'minecraft:copy_components') return 'seamkit:copy_components';
    if (v.startsWith('neoforge:') && (key === 'type' || key === 'condition')) return `forge:${v.slice(9)}`;
    return ref(v);
  }
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      const nk = k.startsWith('neoforge:') ? `forge:${k.slice(9)}` : k;
      o[nk] = rewriteJson(x, tagMap, k);
    }
    if (o.result && typeof o.result === 'object' && !Array.isArray(o.result) && 'id' in o.result && !('item' in o.result)) { o.result = { item: o.result.id, ...Object.fromEntries(Object.entries(o.result).filter(([k]) => k !== 'id')) }; }
    if (typeof o.items === 'string') o.items = [o.items];
    return o;
  }
  return v;
}

const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const canon = (v) => JSON.stringify(sortKeys(v));
const lf = (b) => Buffer.from(b.toString('utf8').replace(/\r\n?/g, '\n'), 'utf8');

function listFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

export function expectedTree(up, tagMap, drops) {
  up.prefetch(GEN);
  const out = new Map(); // port-relative path -> { kind, value }
  for (const rel of up.list().filter((r) => r.startsWith(GEN))) {
    const sub = rel.slice(GEN.length);
    if (drops.includes(sub)) continue;
    const dest = mapPath(sub);
    if (sub.endsWith('.json') && sub.startsWith('data/')) out.set(dest, { json: rewriteJson(JSON.parse(up.read(rel)), tagMap) });
    else out.set(dest, { bytes: lf(up.buf(rel)) });
  }
  return out;
}

export function compare(dir, { subset = false, up = upstreamView(), tagMap = loadJson(TAGMAP), drops = loadJson(DROPS).drops } = {}) {
  const lines = [];
  const want = expectedTree(up, tagMap, drops);
  const have = new Set(listFiles(dir));
  const shipped = new Set(Object.entries(tagMap.tags).filter(([, e]) => e.mode === 'shipped' || e.mode === 'composite').map(([t]) => t.slice(2)));
  let ok = 0;
  const cat = (p) => (/^data\/[^/]+\/([^/]+)/.exec(p) || [, p.split('/')[0]])[1];
  const cw = new Map(), ch = new Map();
  for (const [p, w] of want) {
    cw.set(cat(p), (cw.get(cat(p)) || 0) + 1);
    if (!have.has(p)) { if (!subset) lines.push(`MISSING ${p}`); continue; }
    const raw = fs.readFileSync(path.join(dir, p));
    ch.set(cat(p), (ch.get(cat(p)) || 0) + 1);
    if (w.json) {
      let got;
      try { got = JSON.parse(raw.toString('utf8')); } catch { lines.push(`BAD-JSON ${p}`); continue; }
      if (canon(got) !== canon(w.json)) { lines.push(`DIFFERS ${p}`); continue; }
    } else if (!lf(raw).equals(w.bytes)) { lines.push(`BYTES ${p}`); continue; }
    ok++;
  }
  for (const p of have) {
    if (want.has(p)) continue;
    const m = /^data\/c\/tags\/(?:items|fluids)\/(.+)\.json$/.exec(p);
    if (m && shipped.has(m[1])) continue;
    if (!subset) lines.push(`EXTRA ${p}`);
  }
  if (!subset) for (const [c, n] of cw) if ((ch.get(c) || 0) !== n) lines.push(`COUNT ${c}: ${ch.get(c) || 0} of ${n}`);
  return { lines, ok, total: want.size };
}

// ---- planted faults -----------------------------------------------------------------------------------------------------
function sample(up, tagMap, drops) {
  const want = expectedTree(up, tagMap, drops);
  const root = tmpDir('t6-gen');
  const pick = (re) => [...want.keys()].find((k) => re.test(k));
  const files = [pick(/^assets\/bibliocraft\/blockstates\/.+\.json$/), pick(/^data\/bibliocraft\/recipes\/.+\.json$/), pick(/^data\/bibliocraft\/tags\/items\/.+\.json$/)];
  for (const f of files) {
    const dst = path.join(root, f);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const w = want.get(f);
    fs.writeFileSync(dst, w.json ? `${JSON.stringify(w.json, null, 2)}\n` : w.bytes);
  }
  return { root, files };
}

export function plant(dir) {
  const up = upstreamView(), tagMap = loadJson(TAGMAP), drops = loadJson(DROPS).drops;
  let root, files;
  if (dir && fs.existsSync(dir) && listFiles(dir).length) {
    // a temp copy of the real output: two files are enough
    root = tmpDir('t6-gen');
    const all = listFiles(dir);
    files = [all.find((f) => /^assets\/bibliocraft\/blockstates\/.+\.json$/.test(f)), all.find((f) => /^data\/bibliocraft\/recipes?\/.+\.json$/.test(f))].filter(Boolean);
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.copyFileSync(path.join(dir, f), path.join(root, f)); }
  } else ({ root, files } = sample(up, tagMap, drops));
  try {
    const opts = { subset: true, up, tagMap, drops };
    const clean = compare(root, opts);
    let caught = 0;
    const bs = files.find((f) => f.includes('/blockstates/'));
    const rc = files.find((f) => /\/recipes?\//.test(f));
    const edit = (f, fn) => { const p = path.join(root, f); const before = fs.readFileSync(p, 'utf8'); const after = fn(before); if (after === before) throw new Error(`plant did not change ${f}`); fs.writeFileSync(p, after); return () => fs.writeFileSync(p, before); };
    let undo = edit(bs, (t) => t.replace(/"model":\s*"([^"]+)"/, '"model": "$1_planted"'));
    if (compare(root, opts).lines.some((l) => l.includes(bs))) caught++;
    undo();
    undo = edit(rc, (t) => t.replace(/"(item|tag)":\s*"([^"]+)"/, '"$1": "$2_planted"'));
    if (compare(root, opts).lines.some((l) => l.includes(rc))) caught++;
    undo();
    return { clean: clean.lines.length === 0, caught };
  } finally { rmDir(root); }
}

export function controlCases() {
  const cases = [];
  const p = plant(null);
  cases.push(['a changed blockstate variant', p.clean && p.caught >= 1]);
  const map = loadJson(TAGMAP);
  const f121 = loadJson(path.join(FIX, 'tags-1.21.1.json')).tags, f120 = loadJson(path.join(FIX, 'tags-1.20.1.json')).tags;
  const clean = checkMap({ tagMap: map, f121, f120 });
  const broken = JSON.parse(JSON.stringify(map));
  delete broken.tags['c:ingots/iron'];
  const bad = checkMap({ tagMap: broken, f121, f120 });
  cases.push(['an unmapped c: tag', bad.lines.some((l) => l.startsWith('UNMAPPED-TAG c:ingots/iron')) && !clean.lines.some((l) => l.startsWith('UNMAPPED'))]);
  return cases;
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['expect-generated-tags', 'expect-code-constants', 'compare', 'plant']);
  if (a.flags.has('control')) return reportControl('generated', controlCases());
  if (a.flags.has('check-map')) {
    const r = checkMap({ expectTags: a.vals['expect-generated-tags'] !== undefined ? Number(a.vals['expect-generated-tags']) : undefined, expectConsts: a.vals['expect-code-constants'] !== undefined ? Number(a.vals['expect-code-constants']) : undefined });
    return emit(r.lines, r.lines.length === 0 && r.done === r.total, `TAG MAP COMPLETE ${r.done}/${r.total}, ${r.exact} exact, ${r.ruled} ruled`, 'TAG MAP');
  }
  if (a.vals.compare) {
    const r = compare(path.resolve(repoRoot, a.vals.compare));
    return emit(r.lines, r.lines.length === 0, `GENERATED MATCH ${r.ok} files`, 'GENERATED');
  }
  if ('plant' in a.vals || a.flags.has('plant')) {
    const dir = a.vals.plant ? path.resolve(repoRoot, a.vals.plant) : null;
    const r = plant(dir);
    console.log(r.clean && r.caught === 2 ? 'PLANTED CAUGHT 2/2' : `PLANTED MISSED ${r.caught}/2${r.clean ? '' : ' (the unplanted copy already differs)'}`);
    return r.clean && r.caught === 2 ? 0 : 1;
  }
  console.log('usage: --check-map | --compare <dir> | --plant <dir> | --control');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
