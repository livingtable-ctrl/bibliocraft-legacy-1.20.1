// T6 generated: the port's generated data is the 1.21.1 original's (git 52b2346 src/main/generated) in 1.20.1 shape, and tag-map.json is complete.
//   node tools/port-helper/compare/generated.mjs --check-map [--expect-generated-tags N] [--expect-code-constants M]
//   node tools/port-helper/compare/generated.mjs --compare <dir>        e.g. forge/src/main/generated -> GENERATED MATCH <n> files
//   node tools/port-helper/compare/generated.mjs --plant <dir>          two planted faults on a temp copy -> PLANTED CAUGHT 2/2
//   node tools/port-helper/compare/generated.mjs --control              the selftest cases (a changed blockstate variant, an unmapped c: tag)
//
// --compare rewrites ONLY the upstream side into the expected 1.20.1 form and then requires the port to equal it exactly:
//   plural folders (recipes, loot_tables, advancements, tags/items|blocks|fluids; tags/enchantment stays singular),
//   `c:` tag ids through tag-map.json (a `mapped` tag is replaced by its target; `shipped` and `composite` tags keep their `c:` id),
//   recipe result `id` -> `item`, advancement item predicate: an item id string -> one-element list, a `#tag` string -> `tag` (never an items list of tags),
//   `neoforge:conditions` -> `conditions`, other `neoforge:` keys and all type ids -> `forge:`, `minecraft:copy_components` -> `seamkit:copy_components`,
//   result `components` -> Forge `nbt` in Seam Kit's encoding (dyed_color -> display.color; any other component stops the tool),
//   then BOTH sides go through the one normaliser (R5-18): datagen defaults dropped (sends_telemetry_event false, show_notification true on shaped recipes,
//   result count 1), requirement lists sorted, SNBT nbt parsed, single-branch forge:conditional wrappers flattened.
// A `components` key left in the port output is refused (LEFTOVER-COMPONENTS).
// Files in generated-drops.json are not expected in the port. Blockstates, models and every non-JSON file must be byte-equal (LF-normalised).
// A 1.21 shape that is not listed here is reported as a difference once the port changes it; `data_components`, `component_mergers` and `data_component`
// of the printing-table recipes are kept unchanged on the expected side (the mod's own serializer reads them), so the port must write them as upstream does.
// The owner of the datagen task asks the coordinator to extend this list; it is never edited to fit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs, repoRoot, reportControl, rmDir, tmpDir, upstreamView } from './lib.mjs';
import { codeConstants, generatedCTags, readTagMap } from './tagsrc.mjs';
import { loadTagMap } from '../resources/resources.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TAGMAP = path.join(HERE, 'tag-map.json');
const DROPS = path.join(HERE, 'generated-drops.json');
const CONSTANTS = path.join(HERE, 'tag-constants.json');
const FIX = path.join(HERE, '..', '..', 'gametest', 'fixtures');
const GEN = 'src/main/generated/';

const loadJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ---- tag map ------------------------------------------------------------------------------------------------------------
// tag-map.json is T4's format (loadTagMap): { tags: { "c:x": { target: "forge:x" } | { portShipped: true } } } with extra fields per entry:
//   kind (item|fluid), parts (a port-shipped tag built from other tags and ids), equal (boolean), dropped_1_21_only (array), ruling {advisor, coordinator}.
// Ruling R5-5: an entry is EQUAL when the 1.20.1 item set equals the 1.21.1 fixture set restricted to items that exist on 1.20.1 (existence read from the
// Minecraft 1.20.1 data in the fixture, never hand-listed); the 1.21-only items that were dropped are listed per entry (dropped_1_21_only) and must match.
// An entry that differs in an item that DOES exist on 1.20.1 is not equal and needs an advisor and a coordinator ruling.
export const modeOf = (e) => (e.parts ? 'composite' : e.portShipped ? 'shipped' : 'mapped');
const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);

export function checkMap({ tagMap, constants, gen = generatedCTags(), consts = codeConstants(), expectTags, expectConsts, f121, f120 } = {}) {
  const lines = [];
  if (!tagMap) {
    try { loadTagMap(TAGMAP); } catch (e) { return { lines: [`TAG-MAP-FORMAT ${e.message}`], total: 0, done: 0, exact: 0, ruled: 0 }; }
    tagMap = readTagMap(TAGMAP);
  }
  constants ||= loadJson(CONSTANTS).constants;
  f121 ||= loadJson(path.join(FIX, 'tags-1.21.1.json')).tags;
  f120 ||= loadJson(path.join(FIX, 'tags-1.20.1.json')).tags;
  if (expectTags !== undefined && gen.length !== expectTags) lines.push(`COUNT generated c: tags measured ${gen.length}, expected ${expectTags}`);
  if (expectConsts !== undefined && consts.length !== expectConsts) lines.push(`COUNT Tags constants measured ${consts.length}, expected ${expectConsts}`);
  for (const c of consts) if (!constants[c]) lines.push(`UNMAPPED-CONSTANT ${c} has no entry in tag-constants.json`);
  for (const c of Object.keys(constants)) if (!consts.includes(c)) lines.push(`STALE-CONSTANT ${c} is not a Tags constant of the upstream code`);
  const need = new Set([...gen, ...consts.filter((c) => constants[c]).map((c) => constants[c])]);
  const have = new Set(Object.keys(tagMap.tags || {}));
  for (const t of need) if (!have.has(t)) lines.push(`UNMAPPED-TAG ${t}`);
  for (const t of have) if (!need.has(t)) lines.push(`STALE-TAG ${t}`);
  let exact = 0, ruled = 0, done = 0;
  for (const t of need) {
    const e = tagMap.tags[t];
    if (!e) continue;
    const a = f121[t], b = f120[t];
    if (!a || !b) { lines.push(`NO-FIXTURE ${t}`); continue; }
    const mode = modeOf(e);
    let real, dropped, why;
    if (b.shipped) {
      if (mode !== 'shipped') { lines.push(`MODE-MISMATCH ${t}`); continue; }
      real = false; dropped = b.dropped; why = '';
    } else {
      if (!b.present) { lines.push(`TARGET-MISSING ${t}: ${e.target || (e.parts || []).join(' ')} is not in the 1.20.1 data`); continue; }
      real = b.missing_in_1201.length > 0 || b.extra_in_1201.length > 0;
      dropped = b.missing_not_in_1201;
      why = `missing(exist on 1.20.1) ${b.missing_in_1201.join(',') || '-'}; extra ${b.extra_in_1201.join(',') || '-'}`;
    }
    if (typeof e.equal !== 'boolean') { lines.push(`NO-EQUAL-FLAG ${t}: entry must record "equal": true|false`); continue; }
    if (e.equal !== !real) { lines.push(`EQUAL-FLAG-WRONG ${t}: recorded ${e.equal}, measured ${!real} (${why})`); continue; }
    if (!Array.isArray(e.dropped_1_21_only) || !same([...e.dropped_1_21_only].sort(), [...dropped].sort())) { lines.push(`DROPPED-LIST-WRONG ${t}: recorded ${JSON.stringify(e.dropped_1_21_only)}, measured ${JSON.stringify(dropped)}`); continue; }
    if (!real) exact++;
    else {
      const r = e.ruling || {};
      if (!r.advisor || r.advisor.length < 10 || !r.coordinator || r.coordinator.length < 10) { lines.push(`NO-RULING ${t}: differs on 1.20.1 items (${why}); needs "ruling": {"advisor","coordinator"}`); continue; }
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

// Result `components` -> Forge `nbt`, the encoding Seam Kit's DataComponents/VanillaAccessors use on 1.20.1:
//   minecraft:dyed_color {rgb} (show_in_tooltip absent or true) -> display.color = rgb  (VanillaAccessors.dyedColor: putInt(COLOR, rgb); the tooltip
//   flag is HideFlags bit 64, set only when the flag is false).
// Any other component, or a dyed_color with other fields, has no encoding read from Seam Kit here: stop and ask (throws, never guessed).
export function componentNbt(components) {
  const keys = Object.keys(components);
  for (const k of keys) {
    if (k !== 'minecraft:dyed_color') throw new Error(`NO-ENCODING result component ${k} has no Seam Kit nbt encoding in this tool`);
    const v = components[k];
    if (!v || typeof v !== 'object' || !Number.isInteger(v.rgb) || Object.keys(v).some((x) => x !== 'rgb' && !(x === 'show_in_tooltip' && v[x] === true))) throw new Error(`NO-ENCODING dyed_color shape ${JSON.stringify(v)}`);
  }
  return { display: { color: components['minecraft:dyed_color'].rgb } };
}

// ---- the ONE normaliser (R5-18) -------------------------------------------------------------------------------------------------
// Both the upstream-derived expected file and the port's file go through normalise(), so a difference of form that means the same to the 1.20.1 loader
// never shows up, and a real difference always does. It removes only values the 1.20.1 loader or datagen treats as default or as the same value:
//   advancement: sends_telemetry_event false is dropped; requirements are an AND of ORs, so every OR list is sorted and the lists are sorted
//     (1.20.1 datagen writes has_the_recipe last, 1.21 first);
//   shaped recipe (minecraft:crafting_shaped): show_notification true is dropped; any recipe: a result count of 1 is dropped;
//   result nbt written as an SNBT string is parsed (compounds, quoted strings, plain integers);
//   a single-branch Forge wrapper (forge:conditional recipes[], advancements[]) is flattened into the plain `conditions` form. A wrapper with more than
//   one branch is left alone and so differs.
// Everything else (a wrong value, another key, forge:conditions, a leftover components key) stays a difference.
export function parseSnbt(str) {
  let i = 0;
  const ws = () => { while (/\s/.test(str[i] || '')) i++; };
  const val = () => {
    ws();
    if (str[i] === '{') {
      i++; const o = {}; ws();
      if (str[i] === '}') { i++; return o; }
      for (;;) {
        ws();
        const km = /^(?:"([^"]*)"|([A-Za-z0-9_.+-]+))\s*:/.exec(str.slice(i));
        if (!km) throw new Error('key');
        i += km[0].length;
        o[km[1] ?? km[2]] = val();
        ws();
        if (str[i] === ',') { i++; continue; }
        if (str[i] === '}') { i++; return o; }
        throw new Error('compound');
      }
    }
    if (str[i] === '"') { const m = /^"((?:[^"\\]|\\.)*)"/.exec(str.slice(i)); if (!m) throw new Error('string'); i += m[0].length; return m[1]; }
    const nm = /^-?\d+(?![\w.])/.exec(str.slice(i));
    if (nm) { i += nm[0].length; return Number(nm[0]); }
    throw new Error('value');
  };
  try { const v = val(); ws(); return i === str.length && v && typeof v === 'object' ? v : undefined; } catch { return undefined; }
}

export function normalise(rel, json) {
  let j = JSON.parse(JSON.stringify(json));
  const isAdv = /\/advancements\//.test(rel), isRec = /\/recipes\//.test(rel);
  if (isRec && j && j.type === 'forge:conditional' && Array.isArray(j.recipes) && j.recipes.length === 1 && j.recipes[0] && j.recipes[0].recipe && Array.isArray(j.recipes[0].conditions)) {
    j = { conditions: j.recipes[0].conditions, ...j.recipes[0].recipe };
  }
  if (isAdv && j && Array.isArray(j.advancements) && j.advancements.length === 1 && j.advancements[0] && j.advancements[0].advancement && Array.isArray(j.advancements[0].conditions)) {
    j = { conditions: j.advancements[0].conditions, ...j.advancements[0].advancement };
  }
  if (isAdv) {
    if (j.sends_telemetry_event === false) delete j.sends_telemetry_event;
    if (Array.isArray(j.requirements) && j.requirements.every(Array.isArray)) j.requirements = j.requirements.map((r) => [...r].sort()).sort((x, y) => JSON.stringify(x).localeCompare(JSON.stringify(y)));
  }
  if (isRec) {
    if (j.type === 'minecraft:crafting_shaped' && j.show_notification === true) delete j.show_notification;
    if (j.result && typeof j.result === 'object' && !Array.isArray(j.result)) {
      if (j.result.count === 1) delete j.result.count;
      if (typeof j.result.nbt === 'string') { const p = parseSnbt(j.result.nbt); if (p) j.result.nbt = p; }
    }
  }
  return j;
}

export function rewriteJson(v, tagMap, key = '') {
  const ref = (s) => {
    const m = /^(#?)(c:[a-z0-9_/]+)$/.exec(s);
    if (!m) return s;
    const e = tagMap.tags[m[2]];
    return e && modeOf(e) === 'mapped' ? `${m[1]}${e.target}` : s;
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
      // Forge 47's RecipeManager and advancement loader read the plain key `conditions`; only the condition type ids are forge:-prefixed
      const nk = k === 'neoforge:conditions' ? 'conditions' : k.startsWith('neoforge:') ? `forge:${k.slice(9)}` : k;
      o[nk] = rewriteJson(x, tagMap, k);
    }
    if (o.result && typeof o.result === 'object' && !Array.isArray(o.result) && 'id' in o.result && !('item' in o.result)) { o.result = { item: o.result.id, ...Object.fromEntries(Object.entries(o.result).filter(([k]) => k !== 'id')) }; }
    if (o.result && typeof o.result === 'object' && !Array.isArray(o.result)) {
      // 1.20.1 datagen leaves out a count of 1
      // result components -> Forge nbt, in Seam Kit's encoding (see componentNbt)
      if ('components' in o.result) { o.result.nbt = componentNbt(o.result.components); delete o.result.components; }
    }
    // an advancement item predicate: a "#tag" string is the 1.20.1 `tag` field (never an items list of tags); an item id string is a one-element list
    if (typeof o.items === 'string') {
      if (o.items.startsWith('#')) { o.tag = o.items.slice(1); delete o.items; } else o.items = [o.items];
    }
    return o;
  }
  return v;
}

const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const canon = (v) => JSON.stringify(sortKeys(v));
const hasKey = (v, k) => (Array.isArray(v) ? v.some((x) => hasKey(x, k)) : v && typeof v === 'object' ? Object.keys(v).some((x) => x === k || hasKey(v[x], k)) : false);
const lf = (b) => Buffer.from(b.toString('utf8').replace(/\r\n?/g, '\n'), 'utf8');

function listFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

// ---- ids that do not exist on 1.20.1 (R5-13) ----------------------------------------------------------------------------
// Every `minecraft:` item or block id a data file refers to (keys item, items, id, name, block, blocks and tag `values` entries; tag refs and `tag` keys are not ids)
// must exist in the 1.20.1 client jar (fixtures/ids-1.20.1.json) unless it is a tag entry written `required:false`. substitutions.json is the only way around it.
const SUBS = path.join(HERE, 'substitutions.json');
let EXIST = null;
const existing1201 = () => EXIST || (EXIST = (() => { const j = loadJson(path.join(FIX, 'ids-1.20.1.json')); return new Set([...j.items, ...j.blocks]); })());
export function missingRefs(rel, json, exist = existing1201()) {
  const out = [];
  const walk = (v, k, optional) => {
    if (typeof v === 'string') {
      if (v.startsWith('minecraft:') && !optional && ['item', 'items', 'id', 'name', 'block', 'blocks', 'values'].includes(k) && !exist.has(v)) out.push(v);
      return;
    }
    if (Array.isArray(v)) { v.forEach((x) => walk(x, k, optional)); return; }
    if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, kk, optional || v.required === false);
  };
  walk(json, '', false);
  return [...new Set(out)];
}

export function applySubstitutions(rel, json, subs = loadJson(SUBS).substitutions) {
  let j = json;
  for (const sub of subs) {
    const hit = sub.files ? sub.files.includes(rel) : new RegExp(sub.filesMatch).test(rel);
    if (!hit) continue;
    if (sub.op === 'optional') {
      const vals = Array.isArray(j.values) ? j.values : [];
      j = { ...j, values: vals.map((x) => (x === sub.id ? { id: sub.id, required: false } : x)) };
    } else if (sub.op === 'replace') {
      const swap = (v) => (v === sub.from ? sub.to : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
      j = swap(j);
    }
  }
  return j;
}

export function expectedTree(up, tagMap, drops) {
  up.prefetch(GEN);
  const out = new Map(); // port-relative path -> { kind, value }
  for (const rel of up.list().filter((r) => r.startsWith(GEN))) {
    const sub = rel.slice(GEN.length);
    if (drops.includes(sub)) continue;
    const dest = mapPath(sub);
    if (sub.endsWith('.json') && sub.startsWith('data/')) out.set(dest, { json: normalise(dest, applySubstitutions(dest, rewriteJson(JSON.parse(up.read(rel)), tagMap))) });
    else out.set(dest, { bytes: lf(up.buf(rel)) });
  }
  return out;
}

export function compare(dir, { subset = false, up = upstreamView(), tagMap = readTagMap(TAGMAP), drops = loadJson(DROPS).drops } = {}) {
  const lines = [];
  const want = expectedTree(up, tagMap, drops);
  const have = new Set(listFiles(dir));
  const shipped = new Set(Object.entries(tagMap.tags).filter(([, e]) => modeOf(e) !== 'mapped').map(([t]) => t.slice(2)));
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
      got = normalise(p, got);
      const miss = missingRefs(p, got);
      if (miss.length) { lines.push(`UNAVAILABLE-ID ${p}: ${miss.slice(0, 3).join(', ')} does not exist on 1.20.1`); continue; }
      if (hasKey(got, 'components')) { lines.push(`LEFTOVER-COMPONENTS ${p}`); continue; } // a 1.21 data component left in 1.20.1 output: Forge 47 ignores it
      if (canon(got) !== canon(w.json)) { lines.push(`DIFFERS ${p}`); continue; }
    } else if (!lf(raw).equals(w.bytes)) { lines.push(`BYTES ${p}`); continue; }
    ok++;
  }
  for (const p of have) {
    if (want.has(p)) continue;
    const m = /^data\/c\/tags\/(?:items|fluids)\/(.+)\.json$/.exec(p);
    if (m && shipped.has(m[1])) {
      // port-owned content is not compared, but it must at least be a tag file with entries (an empty shipped tag matches nothing)
      try { const j = JSON.parse(fs.readFileSync(path.join(dir, p), 'utf8')); if (!Array.isArray(j.values) || !j.values.length) lines.push(`SHIPPED-TAG-EMPTY ${p}`); } catch { lines.push(`BAD-JSON ${p}`); }
      continue;
    }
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
  const up = upstreamView(), tagMap = readTagMap(TAGMAP), drops = loadJson(DROPS).drops;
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
    const bsCaught = compare(root, opts).lines.some((l) => l.includes(bs));
    if (bsCaught) caught++;
    undo();
    undo = edit(rc, (t) => t.replace(/"(item|tag)":\s*"([^"]+)"/, '"$1": "$2_planted"'));
    if (compare(root, opts).lines.some((l) => l.includes(rc))) caught++;
    undo();
    return { clean: clean.lines.length === 0, caught, bsCaught };
  } finally { rmDir(root); }
}

const loadMapInputs = () => ({ tagMap: readTagMap(TAGMAP), f121: loadJson(path.join(FIX, 'tags-1.21.1.json')).tags, f120: loadJson(path.join(FIX, 'tags-1.20.1.json')).tags });

export function controlCases() {
  const cases = [];
  let p; try { p = plant(null); } catch { p = { clean: false, caught: 0, bsCaught: false }; } // a tree the sample cannot be built from is a failed control, not a crash
  cases.push(['a changed blockstate variant', p.clean && p.bsCaught === true]);
  const m = loadMapInputs();
  const clean = checkMap(m);
  const broken = JSON.parse(JSON.stringify(m.tagMap));
  delete broken.tags['c:ingots/iron'];
  const bad = checkMap({ ...m, tagMap: broken });
  cases.push(['an unmapped c: tag', bad.lines.some((l) => l.startsWith('UNMAPPED-TAG c:ingots/iron')) && !clean.lines.some((l) => l.startsWith('UNMAPPED'))]);
  return cases;
}

// The declared-rewrite controls: counted by `generated.mjs --control` (CONTROL OK generated N/N), not by the eleven of selftest --control
export function extraControls() {
  const out = [];
  const m = loadMapInputs();
  // R5-5: a planted entry that differs in an item that DOES exist on 1.20.1 is caught; the 1.21-only drop alone is not a difference
  const f120 = JSON.parse(JSON.stringify(m.f120));
  f120['c:ingots/iron'].values = [];
  f120['c:ingots/iron'].missing_in_1201 = ['minecraft:iron_ingot'];
  const r = checkMap({ ...m, f120 });
  out.push(['a planted tag entry that differs in an item that exists on 1.20.1', r.lines.some((l) => l.startsWith('EQUAL-FLAG-WRONG c:ingots/iron'))]);
  const noDrop = JSON.parse(JSON.stringify(m.tagMap));
  noDrop.tags['c:tools'].dropped_1_21_only = [];
  out.push(['a dropped 1.21-only item that is not listed', checkMap({ ...m, tagMap: noDrop }).lines.some((l) => l.startsWith('DROPPED-LIST-WRONG c:tools'))]);
  // the declared rewrites: each 1.21 shape left in the port tree is a mismatch
  const up = upstreamView();
  const tm = readTagMap(TAGMAP), drops = loadJson(DROPS).drops;
  const want = expectedTree(up, tm, drops);
  const first = (re) => [...want.keys()].find((k) => re.test(k));
  const shapes = [
    ['a recipe result left as id', /^data\/bibliocraft\/recipes\/.+\.json$/, (j) => { if (j.result && j.result.item) { j.result = { id: j.result.item, count: j.result.count }; return true; } return false; }],
    ['an advancement item predicate left as a string', /^data\/bibliocraft\/advancements\/.+\.json$/, (j) => { const c = Object.values(j.criteria || {})[0]; const it = c && c.conditions && c.conditions.items && c.conditions.items[0]; if (it && Array.isArray(it.items)) { it.items = it.items[0]; return true; } return false; }],
    ['an advancement tag predicate written as an items list of tags', /^data\/bibliocraft\/advancements\/.+\.json$/, (j) => { const c = Object.values(j.criteria || {})[0]; const it = c && c.conditions && c.conditions.items && c.conditions.items[0]; if (it && typeof it.tag === 'string') { it.items = ['#' + it.tag]; delete it.tag; return true; } return false; }],
    ['forge:conditions on a recipe (Forge 47 reads conditions)', /^data\/bibliocraft\/recipes\/.+\.json$/, (j) => { if (j.conditions) { j['forge:conditions'] = j.conditions; delete j.conditions; return true; } return false; }],
    ['a result component left in the port output', /^data\/bibliocraft\/recipes\/.+\.json$/, (j) => { if (j.result && j.result.nbt) { j.result.components = { 'minecraft:dyed_color': { rgb: j.result.nbt.display.color } }; delete j.result.nbt; return true; } return false; }, 'LEFTOVER-COMPONENTS'],
    ['a result count of 2 where upstream has 1', /^data\/bibliocraft\/recipes\/.+\.json$/, (j) => { if (j.result && typeof j.result === 'object' && !('count' in j.result)) { j.result.count = 2; return true; } return false; }],
    ['a wrong sends_telemetry_event value', /^data\/bibliocraft\/advancements\/.+\.json$/, (j) => { j.sends_telemetry_event = true; return true; }],
    ['a wrong show_notification value', /^data\/bibliocraft\/recipes\/.+\.json$/, (j) => { if (j.type === 'minecraft:crafting_shaped') { j.show_notification = false; return true; } return false; }],
    ['minecraft:ominous_bottle written as a required tag entry', /^data\/bibliocraft\/tags\/items\/potion_shelf_potions\.json$/, (j) => { j.values = j.values.map((x) => (x && x.id === 'minecraft:ominous_bottle' ? x.id : x)); return true; }, 'UNAVAILABLE-ID'],
    ['minecraft:crafter left in a fancy_crafter recipe', /^data\/bibliocraft\/recipes\/wood\/oak\/fancy_crafter\.json$/, (j) => { j.key.C.item = 'minecraft:crafter'; return true; }, 'UNAVAILABLE-ID'],
    ['a fancy_crafter recipe with some other replacement than the dropper', /^data\/bibliocraft\/recipes\/wood\/oak\/fancy_crafter\.json$/, (j) => { j.key.C.item = 'minecraft:hopper'; return true; }],
    ['a neoforge: key left in a recipe', /^data\/bibliocraft\/recipes\/.+\.json$/, (j) => { j['neoforge:conditions'] = [{ type: 'neoforge:mod_loaded', modid: 'x' }]; return true; }],
  ];
  for (const [name, re, mutate, prefix = ''] of shapes) {
    let caught = false;
    const root = tmpDir('t6-shape');
    try {
      const rel = [...want.keys()].find((k) => re.test(k) && (() => { const j = JSON.parse(JSON.stringify(want.get(k).json)); return mutate(j); })());
      if (rel) {
        const j = JSON.parse(JSON.stringify(want.get(rel).json));
        mutate(j);
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), JSON.stringify(j));
        caught = compare(root, { subset: true, up, tagMap: tm, drops }).lines.some((l) => l.includes(rel) && l.startsWith(prefix));
      }
    } finally { rmDir(root); }
    out.push([name, caught]);
  }
  void first;
  // positive control: a correct 1.20.1 datagen shape (SNBT string nbt) is accepted
  {
    const root = tmpDir('t6-shape');
    try {
      const rel = [...want.keys()].find((k) => /^data\/bibliocraft\/recipes\/.+\.json$/.test(k) && want.get(k).json.result && want.get(k).json.result.nbt);
      let ok = false;
      if (rel) {
        const j = JSON.parse(JSON.stringify(want.get(rel).json));
        j.result.nbt = `{display:{color:${j.result.nbt.display.color}}}`;
        fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
        fs.writeFileSync(path.join(root, rel), JSON.stringify(j));
        const upJson = JSON.parse(up.read(GEN + rel.replace('/recipes/', '/recipe/')));
        // the colour must be the upstream rgb, read independently of the rewrite
        ok = upJson.result.components['minecraft:dyed_color'].rgb === want.get(rel).json.result.nbt.display.color && compare(root, { subset: true, up, tagMap: tm, drops }).lines.length === 0;
      }
      out.push(['a correct dyed result written as SNBT is accepted', ok]);
    } finally { rmDir(root); }
  }
  return out;
}

// hand-written golden pairs (golden-shapes.json): independent of the upstream tree, so a rule missing from the rewrite shows up
export function goldenCases() {
  const tm = readTagMap(TAGMAP);
  const g = loadJson(path.join(HERE, 'golden-shapes.json')).pairs;
  const exp = (p) => canon(normalise(mapPath(p.rel), applySubstitutions(mapPath(p.rel), rewriteJson(JSON.parse(JSON.stringify(p.upstream)), tm))));
  const same = (p, v) => canon(normalise(mapPath(p.rel), v)) === exp(p);
  return g.map((p) => [`golden: ${p.name}`, p.port.every((v) => same(p, v)) && p.reject.every((v) => !same(p, v))]);
}

// a shipped c: tag file that is empty must be refused
// R5-13 to R5-15: a missing id is refused, the declared substitutions are the only way round, and the expected tree itself has none left
export function missingIdCases() {
  const exist = existing1201();
  const subs = loadJson(SUBS).substitutions;
  const tagRel = 'data/bibliocraft/tags/items/potion_shelf_potions.json';
  const recRel = 'data/bibliocraft/recipes/wood/oak/fancy_crafter.json';
  const rec = { type: 'minecraft:crafting_shaped', key: { C: { item: 'minecraft:crafter' } }, pattern: ['C'], result: { item: 'bibliocraft:fancy_crafter_oak' } };
  const tag = { values: ['minecraft:potion', 'minecraft:ominous_bottle'] };
  const tagSub = applySubstitutions(tagRel, JSON.parse(JSON.stringify(tag)));
  const recSub = applySubstitutions(recRel, JSON.parse(JSON.stringify(rec)));
  const want = expectedTree(upstreamView(), readTagMap(TAGMAP), loadJson(DROPS).drops);
  const leftovers = [...want].filter(([k, v]) => v.json && missingRefs(k, v.json, exist).length);
  return [
    ['a required minecraft:ominous_bottle tag entry (R5-14)', missingRefs(tagRel, tag, exist).includes('minecraft:ominous_bottle') && missingRefs(tagRel, tagSub, exist).length === 0 && JSON.stringify(tagSub.values[1]) === '{"id":"minecraft:ominous_bottle","required":false}'],
    ['minecraft:crafter in a fancy_crafter recipe without the substitution (R5-15)', missingRefs(recRel, rec, exist).includes('minecraft:crafter') && missingRefs(recRel, recSub, exist).length === 0 && recSub.key.C.item === 'minecraft:dropper' && recSub.pattern[0] === 'C' && applySubstitutions(recRel, rec, []).key.C.item === 'minecraft:crafter'],
    ['the expected tree refers to no id missing on 1.20.1, and the substitution list hits exactly 11 recipe files and 1 tag', leftovers.length === 0 && [...want.keys()].filter((k) => new RegExp(subs[1].filesMatch).test(k)).length === 11 && want.get(tagRel).json.values.some((x) => x && x.id === 'minecraft:ominous_bottle' && x.required === false)],
  ];
}

// component encoding stops, and a required {id} entry is checked too
export function encodingCases() {
  const throws = (c) => { try { componentNbt(c); return false; } catch (e) { return /NO-ENCODING/.test(e.message); } };
  const exist = existing1201();
  return [
    ['a result component with no Seam Kit encoding stops the tool', throws({ 'minecraft:lore': [] }) && throws({ 'minecraft:custom_color': { rgb: 1 } }) && throws({ 'minecraft:dyed_color': { rgb: 1 }, 'minecraft:unbreakable': {} })],
    ['real 1.20.1 ids are known and text-only keys are not: smithing templates, wall banners yes; the generic template key, crafter no', ['minecraft:netherite_upgrade_smithing_template', 'minecraft:coast_armor_trim_smithing_template', 'minecraft:white_wall_banner', 'minecraft:music_disc_5', 'minecraft:dropper'].every((x) => exist.has(x)) && ['minecraft:smithing_template', 'minecraft:sign', 'minecraft:crafter', 'minecraft:ominous_bottle', 'minecraft:crossbow_arrow'].every((x) => !exist.has(x))],
    ['a dyed_color with show_in_tooltip false stops the tool', throws({ 'minecraft:dyed_color': { rgb: 1, show_in_tooltip: false } })],
    ['a required {"id"} tag entry for an id missing on 1.20.1 is refused', missingRefs('data/x/tags/items/t.json', { values: [{ id: 'minecraft:ominous_bottle' }] }, exist).length === 1 && missingRefs('data/x/tags/items/t.json', { values: [{ id: 'minecraft:ominous_bottle', required: false }] }, exist).length === 0],
  ];
}

// a full (non-subset) compare: the whole expected tree passes, a dropped file is MISSING and COUNTed, an extra file is EXTRA
export function fullCompareCase() {
  const up = upstreamView(), tm = readTagMap(TAGMAP), drops = loadJson(DROPS).drops;
  const want = expectedTree(up, tm, drops);
  const root = tmpDir('t6-full');
  try {
    for (const [rel, w] of want) {
      const dst = path.join(root, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, w.json ? `${JSON.stringify(w.json, null, 2)}\n` : w.bytes);
    }
    const opts = { up, tagMap: tm, drops };
    const clean = compare(root, opts).lines.length === 0;
    const victim = [...want.keys()].find((k) => /^data\/bibliocraft\/recipes\//.test(k));
    fs.rmSync(path.join(root, victim));
    const dropped = compare(root, opts).lines;
    fs.writeFileSync(path.join(root, victim), JSON.stringify(want.get(victim).json));
    fs.writeFileSync(path.join(root, 'data/bibliocraft/recipes/zz_extra.json'), '{}');
    const extra = compare(root, opts).lines;
    return ['a full compare: the whole tree passes, a missing file and an extra file fail', clean && dropped.some((l) => l.startsWith('MISSING')) && dropped.some((l) => l.startsWith('COUNT')) && extra.some((l) => l.startsWith('EXTRA'))];
  } finally { rmDir(root); }
}

export function shippedEmptyCase() {
  const tm = readTagMap(TAGMAP), drops = loadJson(DROPS).drops;
  const name = Object.entries(tm.tags).find(([t, e]) => modeOf(e) !== 'mapped' && !t.startsWith('c:dyed/') && !t.includes('player_workstations') && t !== 'c:experience' && t !== 'c:tools')?.[0] || Object.keys(tm.tags).find((t) => modeOf(tm.tags[t]) === 'shipped');
  const root = tmpDir('t6-shipped');
  try {
    const rel = `data/c/tags/items/${name.slice(2)}.json`;
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), JSON.stringify({ values: [] }));
    const lines = compare(root, { subset: true, up: upstreamView(), tagMap: tm, drops }).lines;
    return ['an empty port-shipped tag file', lines.some((l) => l.startsWith('SHIPPED-TAG-EMPTY'))];
  } finally { rmDir(root); }
}

export const allControlCases = () => [...controlCases(), ...extraControls(), ...goldenCases(), ...missingIdCases(), ...encodingCases(), fullCompareCase(), shippedEmptyCase()];

function main() {
  const a = parseArgs(process.argv.slice(2), ['expect-generated-tags', 'expect-code-constants', 'compare', 'plant']);
  if (a.flags.has('control')) {
    // every case is counted: selftest --control uses only controlCases() (its eleven), this run counts all of them
    return reportControl('generated', allControlCases());
  }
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
