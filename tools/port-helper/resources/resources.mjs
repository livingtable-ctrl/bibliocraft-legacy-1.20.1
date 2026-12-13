// Resource script (T4: V6, L6, L1): moves 1.21 datapack shapes to 1.20.1's.
// Shapes covered here: singular folders, neoforge: ids and the conditions key, neoforge.mods.toml name, minecraft:copy_components (listed), c: tags.
// NOT covered (T16 rewrites them in the datagen providers): recipe result `id`, advancement string item predicates, recipe data_components, the
// minecraft:dyeable tag file (it only moves to tags/items).
//   - singular datapack folders -> 1.20.1's plural ones: recipe, loot_table, advancement, tags/item, tags/block
//     (tags/enchantment stays singular: 1.20.1 has plural tag folders only for items, blocks, fluids, entity types and game events)
//   - `neoforge:` ids -> `forge:` for the ids Forge 47 has under that name (mod_loaded, intersection); the `neoforge:conditions` KEY becomes `conditions`
//     only under recipe(s)/ and advancement(s)/ (Forge 47 reads `conditions` only there; `forge:conditions` is read for datapack registries only);
//     elsewhere it stays, is listed for hand work and --check flags it (NEOFORGE-KEY); any other `neoforge:` id is left in place and listed the same way. META-INF/neoforge.mods.toml -> META-INF/mods.toml (path only; the file's contents are T1's)
//   - `minecraft:copy_components` has no mechanical 1.20.1 form: it is listed for hand work (the port uses seamkit:copy_components) and never rewritten
//   - a `c:` tag reference (`c:x`, `#c:x`) is left alone by the rewrite; --check judges it against a tag map
//
//   node tools/port-helper/resources/resources.mjs --dry-run <dir>                         list what --apply would do to a folder
//   node tools/port-helper/resources/resources.mjs --dry-run --upstream <rev> [--compare port/API-DELTA.md]
//                                                                                           same over upstream's generated data in git (read only)
//   node tools/port-helper/resources/resources.mjs --apply <dir>                           rewrite the folder in place
//   node tools/port-helper/resources/resources.mjs --check <dir> --tag-map <tag-map.json>  fail while any covered shape (the first list above) is left (c: tag references AND data/c/tags definition files)
//   node tools/port-helper/resources/resources.mjs --control                               planted-fault control (temp root under os.tmpdir())
//   add --list to print every move, not only the counts
//
// Tag map file format. This file's loadTagMap(file) is the ONLY reader (T6's compare tools import it; keep its signature and the exit code 2 / TAG MAP FORMAT stable). A JSON object with only these keys:
//   "portShipped": ["c:feathers", ...]       tags the port ships itself, kept as `c:` with 1.21.1's contents (Q10)
//   "tags": { "c:ingots/iron": "forge:ingots/iron" | {"target": "..."} | {"portShipped": true}, ... }
// A `c:` tag passes --check only when it is on the port-shipped list (or its entry says portShipped). One mapped to a `forge:` or vanilla tag fails
// (the datagen output must hold the target, not the `c:` tag); one in neither the list nor the map fails.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, repoRoot, rmDir, tmpDir } from '../../infra/lib.mjs';

// 1.21 folder -> 1.20.1 folder, under data/<namespace>/. Longest first never matters: no folder is a prefix of another.
export const FOLDERS = [
  ['recipe', 'recipes'],
  ['loot_table', 'loot_tables'],
  ['advancement', 'advancements'],
  ['tags/item', 'tags/items'],
  ['tags/block', 'tags/blocks'],
];
// 1.21 singular folders that --apply does not rename (upstream holds none) but --check must still refuse
const EXTRA_SINGULAR = ['structure', 'function', 'predicate', 'item_modifier', 'tags/fluid', 'tags/entity_type', 'tags/game_event', 'tags/function'];
const TEXT_EXT = /\.(json|mcmeta)$/i;
const C_REF = /"(#?)(c:[a-z0-9_./-]+)"/g;

// ---- pure rules -------------------------------------------------------------------------------------------------------------------------

// the 1.20.1 path of a file, or the same path when nothing moves
export function movePath(p) {
  if (/(^|\/)META-INF\/neoforge\.mods\.toml$/.test(p)) return p.replace(/neoforge\.mods\.toml$/, 'mods.toml');
  const m = /^((?:.*?\/)??data\/[^/]+\/)(.+)$/.exec(p);
  if (!m) return p;
  for (const [from, to] of FOLDERS) {
    if (m[2].startsWith(`${from}/`)) return m[1] + to + m[2].slice(from.length);
  }
  return p;
}

const NEO = /(?<![a-z0-9_.-])neoforge:[a-z0-9_./-]*/g;
const REWRITABLE = new Set(['neoforge:mod_loaded', 'neoforge:intersection']);
export const hasNeoforgeKey = (text) => /(?<![a-z0-9_.-])neoforge:/.test(text);
// Forge 47 reads "conditions" only in recipes and advancements, so the key is rewritten only under those folders; elsewhere it stays and is flagged
const CONDITIONS_FOLDERS = /(?:^|\/)data\/[^/]+\/(?:recipes?|advancements?)\//;
export function rewriteKeys(text, p = '') {
  const keyed = CONDITIONS_FOLDERS.test(p) ? text.replace(/"neoforge:conditions"(\s*:)/g, '"conditions"$1') : text;
  return keyed.replace(NEO, (id) => (REWRITABLE.has(id) ? `forge:${id.slice(9)}` : id));
}
// neoforge: ids that rewriteKeys leaves alone: hand work
export const handWorkIds = (text, p = '') => [...new Set((rewriteKeys(text, p).match(NEO) ?? []))];
export const hasForgeConditionsKey = (text) => /"forge:conditions"\s*:/.test(text);
export const hasCopyComponents = (text) => text.includes('"minecraft:copy_components"');

export function cRefs(text) {
  const out = [];
  for (const m of text.matchAll(C_REF)) out.push({ hash: m[1] === '#', tag: m[2] });
  return out;
}

export class TagMapError extends Error {}
const C_ID = /^c:[a-z0-9_./-]+$/;
const TARGET_ID = /^(?!c:)[a-z0-9_.-]+:[a-z0-9_./-]+$/; // a forge: or vanilla tag id, no leading #
export function loadTagMap(file) {
  const bad = (m) => { throw new TagMapError(m); };
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { bad(`cannot read the tag map: ${e.message.replace(/[^\x20-\x7e]/g, '?')}`); }
  if (!j || typeof j !== 'object' || Array.isArray(j)) bad('top level must be an object');
  for (const k of Object.keys(j)) if (k !== 'portShipped' && k !== 'tags') bad(`unknown top-level key "${k}"`);
  if (j.portShipped !== undefined && !Array.isArray(j.portShipped)) bad('portShipped must be an array of c: tag strings');
  if (j.tags !== undefined && (!j.tags || typeof j.tags !== 'object' || Array.isArray(j.tags))) bad('tags must be an object');
  const shipped = new Set();
  for (const t of j.portShipped ?? []) { if (typeof t !== 'string' || !C_ID.test(t)) bad(`portShipped entry must be a c: tag id: ${JSON.stringify(t)}`); shipped.add(t); }
  const mapped = new Map();
  for (const [tag, v] of Object.entries(j.tags ?? {})) {
    if (!C_ID.test(tag)) bad(`tags key must be a c: tag id: ${tag}`);
    if (shipped.has(tag)) bad(`${tag} is both on portShipped and in tags`);
    if (typeof v === 'string') { if (!TARGET_ID.test(v)) bad(`${tag}: target must be a forge: or vanilla tag id without #`); mapped.set(tag, v); }
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const hasTarget = typeof v.target === 'string', ship = v.portShipped === true;
      if (hasTarget === ship) bad(`${tag}: exactly one of target (string) or portShipped: true`);
      if (ship) shipped.add(tag);
      else { if (!TARGET_ID.test(v.target)) bad(`${tag}: target must be a forge: or vanilla tag id without #`); mapped.set(tag, v.target); }
    } else bad(`${tag}: entry must be a string or an object`);
  }
  if (shipped.size + mapped.size === 0) bad('the tag map is empty');
  return { shipped, mapped };
}

// ---- file sources: a folder, or upstream's generated data read straight from git --------------------------------------------------------

function dirSource(dir) {
  const files = [];
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r); else files.push(r);
    }
  };
  walk(dir, '');
  return { files, read: (p) => fs.readFileSync(path.join(dir, p), 'utf8') };
}

function gitSource(rev, prefix) {
  const base = `${prefix.replace(/\/$/, '')}/`;
  const listed = git(['ls-tree', '-r', '-z', '--name-only', rev, '--', base]).split('\0').filter(Boolean);
  const files = listed.map((f) => f.slice(base.length)).sort();
  // one git process for every blob; <sha> blob <size>\n<bytes>\n per request
  const wanted = files.filter((f) => TEXT_EXT.test(f));
  const out = execFileSync('git', ['cat-file', '--batch'], { cwd: repoRoot, maxBuffer: 1 << 29, input: wanted.map((f) => `${rev}:${base}${f}`).join('\n') + '\n' });
  const texts = new Map();
  let pos = 0;
  for (const f of wanted) {
    const nl = out.indexOf(0x0a, pos);
    const head = out.toString('latin1', pos, nl).split(' ');
    if (head[1] !== 'blob') throw new Error(`git cat-file: ${f}: ${head.join(' ')}`);
    const size = Number(head[2]);
    texts.set(f, out.toString('utf8', nl + 1, nl + 1 + size));
    pos = nl + 1 + size + 1;
  }
  return { files, read: (p) => texts.get(p) };
}

// ---- plan, apply, check ------------------------------------------------------------------------------------------------------------------

export function plan(src) {
  const moves = [], keyFiles = [], copyFiles = [], handWork = [];
  let condFiles = 0, interFiles = 0;
  for (const p of src.files) {
    const to = movePath(p);
    if (to !== p) moves.push([p, to]);
    if (TEXT_EXT.test(p)) {
      const t = src.read(p);
      if (hasNeoforgeKey(t)) { keyFiles.push(p); const h = handWorkIds(t, p); if (h.length) handWork.push([p, h]); }
      if (hasCopyComponents(t)) copyFiles.push(p);
      if (t.includes('"neoforge:conditions"')) condFiles++;
      if (t.includes('"neoforge:intersection"')) interFiles++;
    }
  }
  return { moves, keyFiles, copyFiles, handWork, condFiles, interFiles };
}

export class ApplyRefused extends Error {}
export function apply(dir) {
  const src = dirSource(dir);
  let moved = 0, rewritten = 0;
  // refuse before touching anything: a destination that exists, or two files moving to one destination
  const have = new Set(src.files), dest = new Set();
  for (const p of src.files) {
    const to = movePath(p);
    if (to === p) continue;
    if (have.has(to) || dest.has(to)) throw new ApplyRefused(`${to} already exists or has two sources`);
    dest.add(to);
  }
  for (const p of src.files) {
    const abs = path.join(dir, p);
    if (TEXT_EXT.test(p)) {
      const t = fs.readFileSync(abs, 'utf8');
      const n = rewriteKeys(t, p);
      if (n !== t) { fs.writeFileSync(abs, n); rewritten++; }
    }
    const to = movePath(p);
    if (to !== p) {
      fs.mkdirSync(path.dirname(path.join(dir, to)), { recursive: true });
      fs.renameSync(abs, path.join(dir, to));
      moved++;
    }
  }
  // drop the folders the moves emptied
  for (const [from] of FOLDERS) {
    const nsRoot = path.join(dir, 'data');
    if (!fs.existsSync(nsRoot)) break;
    for (const ns of fs.readdirSync(nsRoot)) removeEmpty(path.join(nsRoot, ns, from));
  }
  return { moved, rewritten };
}

function removeEmpty(d) {
  if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) return;
  for (const e of fs.readdirSync(d)) removeEmpty(path.join(d, e));
  if (fs.readdirSync(d).length === 0) fs.rmdirSync(d);
}

// violations: [kind, file, detail]; kinds: SINGULAR-FOLDER, NEOFORGE-KEY, NEOFORGE-TOML, COPY-COMPONENTS, C-TAG-MAPPED, C-TAG-UNMAPPED
export function singularExtra(p) {
  const m = /^(?:.*?\/)??data\/[^/]+\/(.+)$/.exec(p);
  return !!m && EXTRA_SINGULAR.some((s) => m[1].startsWith(`${s}/`));
}

// returns { violations: [kind, file, detail], files, dataFiles }
export function check(dir, tagMap) {
  const src = dirSource(dir);
  const v = [];
  for (const p of src.files) {
    if (/(^|\/)neoforge\.mods\.toml$/.test(p)) v.push(['NEOFORGE-TOML', p, 'must be mods.toml']);
    else if (movePath(p) !== p) v.push(['SINGULAR-FOLDER', p, `must be ${movePath(p)}`]);
    else if (singularExtra(p)) v.push(['SINGULAR-FOLDER', p, 'a 1.21 singular folder; 1.20.1 uses the plural']);
    if (!TEXT_EXT.test(p)) continue;
    const t = src.read(p);
    if (hasNeoforgeKey(t)) v.push(['NEOFORGE-KEY', p, `neoforge: left (${[...new Set(t.match(NEO))].join(', ')})`]);
    if (hasForgeConditionsKey(t)) v.push(['FORGE-CONDITIONS-KEY', p, 'Forge 47 reads "conditions" in recipes and advancements, not "forge:conditions"']);
    if (hasCopyComponents(t)) v.push(['COPY-COMPONENTS', p, 'minecraft:copy_components has no 1.20.1 form']);
    const def = /^(?:.*?\/)??data\/c\/tags\/(?:items|blocks|fluids|entity_types|game_events)\/(.+)\.json$/.exec(p);
    const refs = cRefs(t);
    if (def) refs.push({ hash: false, tag: `c:${def[1]}`, def: true });
    for (const { hash, tag, def: isDef } of refs) {
      if (tagMap.shipped.has(tag)) continue;
      const shown = `${isDef ? 'definition of ' : ''}${hash ? '#' : ''}${tag}`;
      if (tagMap.mapped.has(tag)) v.push(['C-TAG-MAPPED', p, `${shown} is mapped to ${tagMap.mapped.get(tag)}: ${isDef ? 'drop the definition' : 'rewrite it'}`]);
      else v.push(['C-TAG-UNMAPPED', p, `${shown} is in neither the tag map nor its port-shipped list`]);
    }
  }
  return { violations: v, files: src.files.length, dataFiles: src.files.filter((p) => /(^|\/)data\//.test(p)).length };
}

// ---- API-DELTA comparison -----------------------------------------------------------------------------------------------------------------

export function deltaCount(md, key) {
  const m = new RegExp(`^\\|\\s*${key}\\s*\\|\\s*(\\d+)\\s*\\|`, 'm').exec(md);
  if (!m) throw new Error(`${key} not found in the API delta file`);
  return Number(m[1]);
}

// ---- control -----------------------------------------------------------------------------------------------------------------------------

const w = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
const FIXTURE_MAP = {
  portShipped: ['c:feathers'],
  tags: { 'c:ingots/iron': 'forge:ingots/iron', 'c:glass_blocks': { target: 'minecraft:glass' }, 'c:strings': { portShipped: true } },
};
// the 1.20.1-shaped content every planted case starts from: a port-shipped c: tag and a tags/enchantment file must be accepted
function cleanTree(root) {
  w(root, 'data/bibliocraft/recipes/ok.json', '{"ingredient":{"tag":"c:feathers"},"other":"#c:feathers","object_form":"c:strings"}');
  w(root, 'data/c/tags/items/feathers.json', '{"values":["minecraft:feather"]}'); // a port-shipped tag's definition is accepted
  w(root, 'data/bibliocraft/tags/enchantment/ok.json', '{"values":["minecraft:mending"]}');
  w(root, 'data/bibliocraft/tags/items/ok.json', '{"values":["#forge:ingots/iron"]}');
  w(root, 'META-INF/mods.toml', 'modLoader="javafml"\n');
}
const FAULTS = [
  ['SINGULAR-FOLDER', (r) => w(r, 'data/bibliocraft/recipe/bad.json', '{}')],
  ['NEOFORGE-KEY', (r) => w(r, 'data/bibliocraft/recipes/bad.json', '{"neoforge:conditions":[{"type":"neoforge:mod_loaded","modid":"x"}]}')],
  ['COPY-COMPONENTS', (r) => w(r, 'data/bibliocraft/loot_tables/bad.json', '{"functions":[{"function":"minecraft:copy_components","source":"block_entity"}]}')],
  ['C-TAG-MAPPED', (r) => w(r, 'data/bibliocraft/recipes/bad.json', '{"values":["#c:ingots/iron"]}')],
  ['C-TAG-UNMAPPED', (r) => w(r, 'data/bibliocraft/recipes/bad.json', '{"ingredient":{"tag":"c:no_such_tag"}}')],
];

function control() {
  const root = tmpDir('t4-resources');
  const cases = [];
  try {
    const mapFile = path.join(root, 'fixture-tag-map.json');
    fs.writeFileSync(mapFile, JSON.stringify(FIXTURE_MAP));
    const self = fileURLToPath(import.meta.url);
    const cli = (dir) => spawnSync(process.execPath, [self, '--check', dir, '--tag-map', mapFile], { encoding: 'utf8' });
    // precondition: a 1.21-shaped tree (singular folder, neoforge: key, shipped c: tag, tags/enchantment) converts to a tree that passes
    const conv = path.join(root, 'converted');
    w(conv, 'data/bibliocraft/recipe/x.json', '{"neoforge:conditions":[{"type":"neoforge:mod_loaded","modid":"x"}],"ingredient":{"type":"neoforge:intersection","children":[]},"tag":"c:feathers"}');
    w(conv, 'data/bibliocraft/tags/item/y.json', '{"values":[]}');
    w(conv, 'data/bibliocraft/tags/enchantment/z.json', '{"values":[]}');
    w(conv, 'META-INF/neoforge.mods.toml', 'modLoader="javafml"\n');
    const before = cli(conv);
    apply(conv);
    const after = cli(conv);
    const beforeKinds = new Set([...before.stdout.matchAll(/^VIOLATION (\S+)/gm)].map((m) => m[1]));
    const kept = fs.existsSync(path.join(conv, 'data/bibliocraft/tags/enchantment/z.json')) && fs.existsSync(path.join(conv, 'data/bibliocraft/recipes/x.json')) &&
      fs.existsSync(path.join(conv, 'META-INF/mods.toml')) && /"conditions"/.test(fs.readFileSync(path.join(conv, 'data/bibliocraft/recipes/x.json'), 'utf8')) && !/forge:conditions/.test(fs.readFileSync(path.join(conv, 'data/bibliocraft/recipes/x.json'), 'utf8')) &&
      fs.readFileSync(path.join(conv, 'data/bibliocraft/recipes/x.json'), 'utf8').includes('"type":"forge:mod_loaded"') && fs.readFileSync(path.join(conv, 'data/bibliocraft/recipes/x.json'), 'utf8').includes('"type":"forge:intersection"') &&
      /"c:feathers"/.test(fs.readFileSync(path.join(conv, 'data/bibliocraft/recipes/x.json'), 'utf8'));
    const pre = before.status !== 0 && ['SINGULAR-FOLDER', 'NEOFORGE-KEY', 'NEOFORGE-TOML'].every((k) => beforeKinds.has(k)) && after.status === 0 && /RESOURCES CLEAN/.test(after.stdout) && kept;
    console.log(`${pre ? 'ok  ' : 'FAIL'} precondition: the 1.21-shaped tree fails, converts, and then passes (c:feathers and tags/enchantment stay)`);
    const clean = path.join(root, 'clean');
    cleanTree(clean);
    const cleanRun = cli(clean);
    console.log(`${cleanRun.status === 0 ? 'ok  ' : 'FAIL'} precondition: the clean tree passes`);
    // more uncounted preconditions: ids with no Forge form stay and are flagged, a wrong key is flagged, 1.21 folders other than the five are flagged,
    // a malformed map, an empty folder and a missing folder are refused (exit 2), so no check passes by looking at nothing
    const odd = path.join(root, 'odd');
    cleanTree(odd);
    w(odd, 'data/bibliocraft/recipes/a.json', '{"type":"neoforge:components"}');
    const oddRun = cli(odd);
    const oddKept = fs.readFileSync(path.join(odd, 'data/bibliocraft/recipes/a.json'), 'utf8');
    apply(odd);
    const oddAfter = fs.readFileSync(path.join(odd, 'data/bibliocraft/recipes/a.json'), 'utf8');
    const wrongKey = path.join(root, 'wrongkey');
    cleanTree(wrongKey);
    w(wrongKey, 'data/bibliocraft/recipes/a.json', '{"forge:conditions":[]}');
    w(wrongKey, 'data/bibliocraft/structure/s.nbt', 'x');
    const wk = cli(wrongKey);
    const emptyDir = path.join(root, 'empty');
    fs.mkdirSync(emptyDir);
    const badMapFile = path.join(root, 'bad-map.json');
    fs.writeFileSync(badMapFile, JSON.stringify({ portShipped: ['c:feathers'], tags: { 'c:feathers': 'forge:feathers' } }));
    const badMap = spawnSync(process.execPath, [self, '--check', clean, '--tag-map', badMapFile], { encoding: 'utf8' });
    const vanilla = path.join(root, 'vanilla');
    cleanTree(vanilla);
    w(vanilla, 'data/bibliocraft/recipes/v.json', '{"tag":"c:glass_blocks"}');
    const van = cli(vanilla);
    const defTree = path.join(root, 'deftree');
    cleanTree(defTree);
    w(defTree, 'data/c/tags/items/ingots/iron.json', '{"values":[]}');
    const dt = cli(defTree);
    const cacheOnly = path.join(root, 'cacheonly');
    w(cacheOnly, '.cache/abc', 'x');
    const conflict = path.join(root, 'conflict');
    w(conflict, 'data/bibliocraft/recipe/r.json', '{"neoforge:conditions":[]}');
    w(conflict, 'data/bibliocraft/recipes/r.json', '{}');
    const cfBefore = fs.readFileSync(path.join(conflict, 'data/bibliocraft/recipe/r.json'), 'utf8');
    const cf = spawnSync(process.execPath, [self, '--apply', conflict], { encoding: 'utf8' });
    const cfAfter = fs.readFileSync(path.join(conflict, 'data/bibliocraft/recipe/r.json'), 'utf8');
    const badMap2 = path.join(root, 'bad-map2.json');
    fs.writeFileSync(badMap2, JSON.stringify({ portShipped: { 'c:feathers': true } }));
    const bm2 = spawnSync(process.execPath, [self, '--check', clean, '--tag-map', badMap2], { encoding: 'utf8' });
    const hw = (p) => plan({ files: [p], read: () => '{"neoforge:conditions":[]}' }).handWork.length;
    const loot = path.join(root, 'loot');
    w(loot, 'data/bibliocraft/loot_table/l.json', '{"neoforge:conditions":[]}');
    apply(loot);
    const lootAfter = fs.readFileSync(path.join(loot, 'data/bibliocraft/loot_tables/l.json'), 'utf8');
    const lootRun = cli(loot);
    const extra = [
      ['the conditions key is hand work outside recipes and advancements and not inside them', hw('data/bibliocraft/loot_table/l.json') === 1 && hw('data/bibliocraft/recipe/r.json') === 0],
      ['the conditions key outside recipes and advancements is left alone and flagged', lootAfter.includes('"neoforge:conditions"') && lootRun.status === 1 && /VIOLATION NEOFORGE-KEY/.test(lootRun.stdout)],
      ['a c: tag mapped to a vanilla tag (object target form) fails as C-TAG-MAPPED', van.status === 1 && /VIOLATION C-TAG-MAPPED/.test(van.stdout)],
      ['a leftover definition file of a mapped c: tag fails as C-TAG-MAPPED', dt.status === 1 && /VIOLATION C-TAG-MAPPED data\/c\/tags\/items\/ingots\/iron\.json/.test(dt.stdout)],
      ['a folder holding no data/ file is refused (exit 2)', cli(cacheOnly).status === 2],
      ['--apply refuses a destination conflict before touching anything (exit 2, REFUSED)', cf.status === 2 && /REFUSED/.test(cf.stdout) && cfBefore === cfAfter],
      ['a portShipped that is not an array is a TAG MAP FORMAT error, exit 2', bm2.status === 2 && /TAG MAP FORMAT/.test(bm2.stdout)],
      ['a data/ folder inside a moved path is not mistaken for the root', movePath('data/bibliocraft/recipe/data/minecraft/f.json') === 'data/bibliocraft/recipes/data/minecraft/f.json'],
      ['an unknown neoforge: id is flagged and left in place', oddRun.status !== 0 && /NEOFORGE-KEY/.test(oddRun.stdout) && oddKept === oddAfter],
      ['a forge:conditions key and a 1.21 structure folder are flagged', /FORGE-CONDITIONS-KEY/.test(wk.stdout) && /SINGULAR-FOLDER data\/bibliocraft\/structure/.test(wk.stdout)],
      ['an empty folder is refused (exit 2), not reported clean', cli(emptyDir).status === 2],
      ['a missing folder is refused (exit 2)', cli(path.join(root, 'nope')).status === 2],
      ['a tag map with a tag both shipped and mapped is refused (exit 2)', badMap.status === 2 && /TAG MAP FORMAT/.test(badMap.stdout)],
    ];
    for (const [name, ok] of extra) console.log(`${ok ? 'ok  ' : 'FAIL'} precondition: ${name}`);
    if (extra.some(([, ok]) => !ok)) { console.log('CONTROL FAILED precondition'); return 1; }
    for (const [kind, plant] of FAULTS) {
      const d = path.join(root, `fault-${kind}`);
      cleanTree(d);
      plant(d);
      const r = cli(d);
      const kinds = [...r.stdout.matchAll(/^VIOLATION (\S+)/gm)].map((m) => m[1]);
      cases.push([`planted ${kind} fails the check and is reported as exactly that`, r.status !== 0 && kinds.length >= 1 && kinds.every((k) => k === kind)]);
    }
    if (!pre || cleanRun.status !== 0) { console.log('CONTROL FAILED precondition'); return 1; }
    const pass = cases.filter(([, ok]) => ok).length;
    for (const [name, ok] of cases) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
    console.log(pass === 5 && cases.length === 5 ? 'CONTROL OK 5/5' : `CONTROL FAILED ${pass}/${cases.length}`);
    return pass === 5 && cases.length === 5 ? 0 : 1;
  } finally { rmDir(root); }
}

// ---- cli ---------------------------------------------------------------------------------------------------------------------------------

function arg(argv, name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }

function main(argv) {
  if (argv.includes('--control')) return control();
  const list = argv.includes('--list');
  if (argv.includes('--check')) {
    const dir = arg(argv, '--check'), mapFile = arg(argv, '--tag-map');
    if (!dir || !mapFile) { console.error('usage: --check <dir> --tag-map <tag-map.json>'); return 2; }
    let tm;
    try { tm = loadTagMap(path.resolve(mapFile)); } catch (e) { if (e instanceof TagMapError) { console.log(`TAG MAP FORMAT: ${e.message}`); return 2; } throw e; }
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) { console.log(`NOT A FOLDER: ${dir}`); return 2; }
    const r = check(path.resolve(dir), tm);
    const v = r.violations;
    console.log(`scanned ${r.files} files, ${r.dataFiles} under data/`);
    if (r.dataFiles === 0) { console.log('NOTHING TO CHECK: no file under a data/ folder'); return 2; }
    for (const [kind, file, detail] of v.slice(0, list ? v.length : 50)) console.log(`VIOLATION ${kind} ${file}: ${detail}`);
    if (v.length > 50 && !list) console.log(`... ${v.length - 50} more (use --list)`);
    console.log(v.length ? `RESOURCES NOT CLEAN ${v.length} violation(s)` : 'RESOURCES CLEAN');
    return v.length ? 1 : 0;
  }
  if (argv.includes('--apply')) {
    const dir = arg(argv, '--apply');
    if (!dir) { console.error('usage: --apply <dir>'); return 2; }
    let r;
    try { r = apply(path.resolve(dir)); } catch (e) { if (e instanceof ApplyRefused) { console.log(`REFUSED: ${e.message}`); return 2; } throw e; }
    console.log(`APPLIED ${r.moved} file(s) moved, ${r.rewritten} file(s) with neoforge: keys rewritten`);
    return 0;
  }
  if (argv.includes('--dry-run')) {
    const rev = arg(argv, '--upstream');
    const dirArg = rev ? undefined : arg(argv, '--dry-run');
    let src, label;
    if (rev) {
      const full = git(['rev-parse', '--verify', `${rev}^{commit}`]).trim();
      src = gitSource(full, arg(argv, '--upstream-path') ?? 'src/main/generated');
      label = `upstream ${full.slice(0, 7)}`;
    } else {
      if (!dirArg) { console.error('usage: --dry-run <dir> | --dry-run --upstream <rev> [--compare <API-DELTA.md>]'); return 2; }
      src = dirSource(path.resolve(dirArg));
      label = 'folder';
    }
    const p = plan(src);
    const byFolder = new Map();
    for (const [from] of p.moves) { const k = /^data\/[^/]+\/(tags\/\w+|\w+)\//.exec(from)?.[1] ?? 'META-INF'; byFolder.set(k, (byFolder.get(k) ?? 0) + 1); }
    console.log(`DRY RUN (${label}): ${src.files.length} files`);
    for (const [k, n] of [...byFolder].sort()) console.log(`  folder ${k}: ${n} file(s) move`);
    console.log(`  folder moves: ${p.moves.length} file(s)`);
    console.log(`  neoforge: key files: ${p.keyFiles.length}`);
    console.log(`  files with a neoforge: key or id that has no Forge form here (hand work): ${p.handWork.length}`);
    console.log(`  minecraft:copy_components files (hand work): ${p.copyFiles.length}`);
    if (list) for (const [a, b] of p.moves) console.log(`MOVE ${a} -> ${b}`);
    for (const f of p.keyFiles) console.log(`KEYS ${f}`);
    for (const [f, ids] of p.handWork) console.log(`MANUAL neoforge ids ${ids.join(',')} ${f}`);
    for (const f of p.copyFiles) console.log(`MANUAL copy_components ${f}`);
    const cmp = arg(argv, '--compare');
    if (cmp) {
      const md = fs.readFileSync(path.resolve(cmp), 'utf8');
      const per = { advancement: 'advancements', loot_table: 'lootTables', recipe: 'recipes', 'tags/block': 'tagsBlock', 'tags/item': 'tagsItem' };
      const perOk = Object.entries(per).every(([folder, key]) => {
        const same = (byFolder.get(folder) ?? 0) === deltaCount(md, key);
        console.log(`${same ? 'ok  ' : 'FAIL'} folder ${folder}: dry run ${byFolder.get(folder) ?? 0}, API-DELTA ${key} ${deltaCount(md, key)}`);
        return same;
      }) && !byFolder.has('tags/enchantment');
      const want = { singularFolderFiles: deltaCount(md, 'singularFolderFiles'), neoforgeKeyFiles: deltaCount(md, 'neoforgeKeyFiles'), copyComponents: deltaCount(md, 'copyComponents'), neoforgeConditions: deltaCount(md, 'neoforgeConditions'), neoforgeIntersection: deltaCount(md, 'neoforgeIntersection') };
      const got = { singularFolderFiles: p.moves.length, neoforgeKeyFiles: p.keyFiles.length, copyComponents: p.copyFiles.length, neoforgeConditions: p.condFiles, neoforgeIntersection: p.interFiles };
      let ok = perOk;
      for (const k of Object.keys(want)) {
        const same = want[k] === got[k];
        ok &&= same;
        console.log(`${same ? 'ok  ' : 'FAIL'} ${k}: dry run ${got[k]}, API-DELTA ${want[k]}`);
      }
      console.log(ok ? 'DRY RUN MATCHES API-DELTA' : 'DRY RUN DIFFERS FROM API-DELTA');
      return ok ? 0 : 1;
    }
    return 0;
  }
  console.error('usage: resources.mjs --dry-run | --apply | --check | --control (see the header comment)');
  return 2;
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
