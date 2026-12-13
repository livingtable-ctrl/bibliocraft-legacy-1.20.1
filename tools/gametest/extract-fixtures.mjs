// T6 fixtures: facts of the 1.21.1 original, extracted from git 52b2346 and from the NeoForge 21.1.238 / Minecraft 1.21.1 data jars, written
// as deterministic JSON (sorted keys, 2 spaces, LF) to tools/gametest/fixtures. The GameTests (T17) and the tag map check read them.
//   node tools/gametest/extract-fixtures.mjs --write [--downloads <dir>] [--forge-jar <f>] [--mc1201-jar <f>]
//   node tools/gametest/extract-fixtures.mjs --check       re-extract and compare byte for byte -> FIXTURES MATCH 52b2346
//   node tools/gametest/extract-fixtures.mjs --control     planted faults on a temp copy
// Jars (never committed; kept in ports/bibliocraft/downloads/): neoforge-21.1.238-universal.jar (c: tag data) and
// minecraft-server-1.21.1.jar (a bundler; its inner server jar holds data/minecraft). The 1.20.1 sets of the mapped tags come from the Forge 47.4.x
// universal jar (data/forge/tags) and the Minecraft 1.20.1 jar (data/minecraft/tags) in the Gradle cache. Fixture headers hold coordinates and
// sha256 only, never a local path.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, javaList, repoRoot, tmpDir, rmDir, UPSTREAM_BASE, upstreamView } from '../port-helper/compare/lib.mjs';
import { constants, keysOf } from '../port-helper/compare/nbt-keys.mjs';
import { statements } from '../port-helper/compare/codecs.mjs';
import { registryFacts, configFacts, payloadFacts } from '../port-helper/compare/ids.mjs';
import { codeConstants, generatedCTags, readTagMap } from '../port-helper/compare/tagsrc.mjs';
import { openZip } from './zip.mjs';
import { collectTags, resolveTag } from './tagdata.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FIXDIR = path.join(HERE, 'fixtures');
export const TAGMAP = path.join(repoRoot, 'tools', 'port-helper', 'compare', 'tag-map.json');

export const JARS = {
  neoforge: { file: 'neoforge-21.1.238-universal.jar', coordinate: 'net.neoforged:neoforge:21.1.238:universal', url: 'https://maven.neoforged.net/releases/net/neoforged/neoforge/21.1.238/neoforge-21.1.238-universal.jar', sha256: '250768640c7abfe36a344b7f7b639269c0d1ee9147f80aaf3cb1a46e1c843ca8' },
  minecraft: { file: 'minecraft-server-1.21.1.jar', coordinate: 'minecraft:server:1.21.1', url: 'https://piston-data.mojang.com/v1/objects/59353fb40c36d304f2035d51e7d6e6baa98dc05c/server.jar', sha256: 'e3bc55693e93cda0188f2e60aea28113fc647c5e85a15fa3d1b347349231b4bb' },
};

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = stable(v[k]); return o; }
  return v;
}
export const text = (v) => `${JSON.stringify(stable(v), null, 2)}\n`;

const header = (extra = {}) => ({ source: `git ${UPSTREAM_BASE} (MinecraftschurliMods/Bibliocraft-Legacy, version/1.21.1)`, ...extra });
const jarHeader = (...keys) => keys.map((k) => ({ coordinate: JARS[k].coordinate, url: JARS[k].url, sha256: JARS[k].sha256 }));

// ---- git facts -----------------------------------------------------------------------------------------------------
function gitFiles(prefix) {
  const up = upstreamView();
  return up.list().filter((r) => r.startsWith(prefix));
}

function blockstates(up) {
  const out = {};
  for (const rel of gitFiles('src/main/generated/assets/bibliocraft/blockstates/')) {
    const id = path.posix.basename(rel, '.json');
    const json = JSON.parse(up.read(rel));
    const props = {};
    const add = (cond) => { for (const [k, v] of Object.entries(cond)) { if (k === 'OR' || k === 'AND') { for (const c of v) add(c); continue; } for (const x of String(v).split('|')) (props[k] ||= new Set()).add(x); } };
    for (const key of Object.keys(json.variants || {})) if (key) add(Object.fromEntries(key.split(',').map((p) => p.split('='))));
    for (const part of json.multipart || []) if (part.when) add(part.when);
    out[id] = Object.fromEntries(Object.entries(props).map(([k, s]) => [k, [...s].sort()]));
  }
  return out;
}

function recipeIds(up) {
  const ids = [];
  for (const rel of up.list()) {
    const m = /^src\/main\/(?:generated|resources)\/data\/([^/]+)\/recipe\/(.+)\.json$/.exec(rel);
    if (m) ids.push(`${m[1]}:${m[2]}`);
  }
  return ids.sort();
}

function lootDrops(up) {
  const out = {};
  for (const rel of gitFiles('src/main/generated/data/bibliocraft/loot_table/')) {
    const id = rel.replace(/^.*\/loot_table\//, '').replace(/\.json$/, '');
    const j = JSON.parse(up.read(rel));
    out[id] = {
      type: j.type,
      pools: (j.pools || []).map((p) => ({
        rolls: p.rolls, bonus_rolls: p.bonus_rolls,
        conditions: (p.conditions || []).map((c) => c.condition),
        entries: (p.entries || []).map((e) => ({ type: e.type, name: e.name || null, functions: (e.functions || []).map((f) => f.function), conditions: (e.conditions || []).map((c) => c.condition) })),
      })),
    };
  }
  return out;
}

function sourceFacts(up) {
  const rels = javaList(up);
  const c = constants(up, rels);
  const nbt = {}, codecs = {};
  for (const rel of rels) {
    const k = keysOf(up.read(rel), c.perFile.get(rel) || new Map(), c.global, new Set(rels.map((r) => path.posix.basename(r, '.java'))));
    if (k.length) nbt[rel.replace(/^src\/main\/java\/com\/github\/minecraftschurlimods\/bibliocraft\//, '')] = k;
    const st = statements(up.read(rel)).map((s) => s.text);
    if (st.length) codecs[rel.replace(/^src\/main\/java\/com\/github\/minecraftschurlimods\/bibliocraft\//, '')] = st;
  }
  return { nbt, codecs, registry: [...registryFacts(up, rels)].sort(), config: [...configFacts(up, rels)].sort(), payloads: [...payloadFacts(up, rels, rels)].sort() };
}

// ---- jars -------------------------------------------------------------------------------------------------------------
export function openJars(dl) {
  const jar = (k) => {
    const p = path.join(dl, JARS[k].file);
    if (!fs.existsSync(p)) throw new Error(`missing download ${JARS[k].file} (expected in the downloads folder next to the repo)`);
    const buf = fs.readFileSync(p);
    if (sha256(buf) !== JARS[k].sha256) throw new Error(`${JARS[k].file}: sha256 differs from the one recorded in this script`);
    return buf;
  };
  const nf = openZip(jar('neoforge'));
  const bundle = openZip(jar('minecraft'));
  const innerName = bundle.names().find((n) => /^META-INF\/versions\/[^/]+\/server-[^/]+\.jar$/.test(n));
  if (!innerName) throw new Error('no inner server jar in the Minecraft bundler');
  return { nf, mc: openZip(bundle.read(innerName)) };
}

// the c: tag item sets of 1.21.1 (items) and the fluid tag, resolved through nested tags
export function tags121(jars, names) {
  const items = collectTags([jars.nf, jars.mc], 'item');
  const fluids = collectTags([jars.nf, jars.mc], 'fluid');
  const out = {};
  for (const name of names) {
    const src = items.has(name) ? ['item', items] : fluids.has(name) ? ['fluid', fluids] : null;
    if (!src) throw new Error(`tag ${name} is in neither the item nor the fluid data of 1.21.1`);
    out[name] = { kind: src[0], values: resolveTag(src[1], name) };
  }
  return out;
}

export function findGradleJars(opts = {}) {
  const gradle = path.join(os.homedir(), '.gradle');
  let forge = opts.forge, mc = opts.mc;
  if (!forge) {
    const base = path.join(gradle, 'caches', 'modules-2', 'files-2.1', 'net.minecraftforge', 'forge');
    const vers = fs.existsSync(base) ? fs.readdirSync(base).filter((v) => /^1\.20\.1-47\.4\.\d+$/.test(v)).sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop())) : [];
    for (const v of vers.reverse()) {
      for (const h of fs.readdirSync(path.join(base, v))) {
        const f = path.join(base, v, h, `forge-${v}-universal.jar`);
        if (fs.existsSync(f)) { forge = f; break; }
      }
      if (forge) break;
    }
  }
  if (!mc) {
    const f = path.join(gradle, 'caches', 'neoformruntime', 'artifacts', 'minecraft_1.20.1_client.jar');
    if (fs.existsSync(f)) mc = f;
  }
  return { forge, mc };
}

export const modeOf = (e) => (e.parts ? 'composite' : e.portShipped ? 'shipped' : 'mapped');

export function tags1201(tagMap, jars, t121) {
  const forge = openZip(jars.forge), mc = openZip(jars.mc);
  const items = collectTags([forge, mc], 'items');
  const exists = new Set(mc.names().filter((n) => /^assets\/minecraft\/models\/item\/[^/]+\.json$/.test(n)).map((n) => `minecraft:${n.slice('assets/minecraft/models/item/'.length, -5)}`));
  const out = {};
  for (const [name, e] of Object.entries(tagMap.tags)) {
    if (modeOf(e) === 'shipped') {
      // the port ships the tag itself: 1.21.1's contents, limited to items that exist on 1.20.1 (an item model exists for every item)
      const vals = t121[name].values;
      out[name] = { shipped: true, values: t121[name].kind === 'item' ? vals.filter((v) => exists.has(v)) : vals, dropped: t121[name].kind === 'item' ? vals.filter((v) => !exists.has(v)) : [] };
      continue;
    }
    const src = e.kind === 'fluid' ? collectTags([forge, mc], 'fluids') : items;
    const parts = e.parts ? e.parts : [`#${e.target}`];
    const vals = new Set();
    let present = true;
    for (const part of parts) {
      if (part.startsWith('#')) { if (src.has(part.slice(1))) resolveTag(src, part.slice(1)).forEach((v) => vals.add(v)); else present = false; } else vals.add(part);
    }
    const values = [...vals].sort();
    const want = t121[name].values;
    const missing = want.filter((v) => !vals.has(v));
    out[name] = { target: e.target || null, parts: e.parts ? parts : undefined, present, values, missing_in_1201: missing.filter((v) => exists.has(v)), missing_not_in_1201: missing.filter((v) => !exists.has(v)), extra_in_1201: values.filter((v) => !want.includes(v)) };
  }
  const idOf = (j, coordinate) => ({ coordinate, sha256: sha256(fs.readFileSync(j)) });
  return { sets: out, header: [idOf(jars.forge, `net.minecraftforge:forge:${/forge-(1\.20\.1-47\.4\.\d+)-universal/.exec(jars.forge)[1]}:universal`), idOf(jars.mc, 'minecraft:client:1.20.1 (data/minecraft/tags, item models)')] };
}

// ---- build ------------------------------------------------------------------------------------------------------------
export function build({ downloads, forgeJar, mc1201Jar }) {
  const up = upstreamView();
  up.prefetch('src/');
  const files = new Map();
  const put = (name, data) => files.set(name, text(data));
  const bs = blockstates(up);
  put('blockstates.json', { header: header(), blocks: bs });
  put('recipe-ids.json', { header: header(), ids: recipeIds(up) });
  put('loot-drops.json', { header: header(), tables: lootDrops(up) });
  const sf = sourceFacts(up);
  put('nbt-keys.json', { header: header(), classes: sf.nbt });
  put('codec-statements.json', { header: header(), classes: sf.codecs });
  put('registry-ids.json', { header: header(), registry: sf.registry, config: sf.config, payloads: sf.payloads });
  const tagMap = readTagMap(TAGMAP);
  const names = Object.keys(tagMap.tags).sort();
  const jars = openJars(downloads);
  const t121 = tags121(jars, names);
  put('tags-1.21.1.json', { header: header({ jars: jarHeader('neoforge', 'minecraft') }), tags: t121 });
  const g = findGradleJars({ forge: forgeJar, mc: mc1201Jar });
  if (!g.forge || !g.mc) throw new Error('the Forge 47.4.x universal jar or the Minecraft 1.20.1 jar was not found in the Gradle cache (use --forge-jar / --mc1201-jar)');
  const t = tags1201(tagMap, g, t121);
  { // which minecraft: ids exist on 1.20.1
    // blocks: the blockstate files (exact). items: the game's item names (lang keys item.minecraft.<id>) plus the smithing templates, which have no own key
    // (item models), minus lang keys that are text only (generic template name, old 1.19 pottery shard names, items with a different id).
    const mc = openZip(g.mc);
    const lang = JSON.parse(mc.read('assets/minecraft/lang/en_us.json').toString('utf8'));
    const fromLang = Object.keys(lang).filter((k) => k.startsWith('item.minecraft.') && !k.slice(15).includes('.')).map((k) => k.slice(15));
    const models = mc.names().filter((n) => /^assets\/minecraft\/models\/item\/[^/]+_smithing_template\.json$/.test(n)).map((n) => n.slice('assets/minecraft/models/item/'.length, -5));
    const NOT_IDS = new Set(['smithing_template', 'sign', 'lodestone_compass', 'ominous_banner', 'set_spawn']);
    const items = [...new Set([...fromLang, ...models])].filter((n) => !NOT_IDS.has(n) && !/_pottery_shard$/.test(n) && !n.startsWith('pottery_shard_')).sort().map((n) => `minecraft:${n}`);
    const blocks = mc.names().filter((n) => /^assets\/minecraft\/blockstates\/[^/]+\.json$/.test(n)).map((n) => `minecraft:${n.slice('assets/minecraft/blockstates/'.length, -5)}`).sort();
    put('ids-1.20.1.json', { header: { source: 'Minecraft 1.20.1 client jar: blockstate files, lang keys item.minecraft.*, smithing template item models', jars: [t.header[1]] }, items, blocks });
  }
  put('tags-1.20.1.json', { header: { source: 'Forge 47.4.x universal jar data/forge/tags and Minecraft 1.20.1 data/minecraft/tags, resolved through nested tags', jars: t.header }, tags: t.sets });
  return files;
}

export function writeAll(files, dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [n, c] of files) fs.writeFileSync(path.join(dir, n), c, 'utf8');
}

export function compareDir(files, dir) {
  const bad = [];
  for (const [n, c] of files) {
    const p = path.join(dir, n);
    if (!fs.existsSync(p)) bad.push(`${n}: missing`);
    else if (fs.readFileSync(p, 'utf8').replace(/\r\n?/g, '\n') !== c) bad.push(`${n}: differs`);
  }
  if (fs.existsSync(dir)) for (const n of fs.readdirSync(dir)) if (!files.has(n)) bad.push(`${n}: not produced by the extractor`);
  return bad;
}

function main() {
  const argv = process.argv.slice(2);
  const val = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const downloads = path.resolve(val('downloads') || path.join(repoRoot, '..', 'downloads'));
  const opts = { downloads, forgeJar: val('forge-jar'), mc1201Jar: val('mc1201-jar') };
  try {
    if (argv.includes('--control')) {
      const files = build(opts);
      const tmp = tmpDir('t6-fix');
      try {
        writeAll(files, tmp);
        const clean = compareDir(files, tmp).length === 0;
        const f = path.join(tmp, 'recipe-ids.json');
        fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"bibliocraft:', '"bibliocraft:x_'));
        const bad = compareDir(files, tmp).length > 0;
        console.log(clean && bad ? 'CONTROL OK extract-fixtures 1/1' : 'CONTROL FAILED extract-fixtures');
        return clean && bad ? 0 : 1;
      } finally { rmDir(tmp); }
    }
    const files = build(opts);
    if (argv.includes('--write')) { writeAll(files, FIXDIR); console.log(`FIXTURES WRITTEN ${files.size} files`); return 0; }
    if (argv.includes('--check')) {
      const bad = compareDir(files, FIXDIR);
      if (bad.length) { for (const b of bad) console.log(`FIXTURE ${b}`); console.log('FIXTURES DIFFER'); return 1; }
      console.log(`FIXTURES MATCH ${UPSTREAM_BASE.slice(0, 7)}`);
      return 0;
    }
    console.log('usage: --write | --check | --control');
    return 2;
  } catch (e) { console.log(`FIXTURES FAILED ${e.message}`); return 1; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
void git; void generatedCTags; void codeConstants;
