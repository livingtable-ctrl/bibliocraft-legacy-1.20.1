// Release jar judge, written by T1 (used by the release task; a task never writes the checker that judges it).
//   node tools/infra/check-jar.mjs --release [jar]        check the reobfuscated release jar (default: the one jar in forge/build/libs)
//   node tools/infra/check-jar.mjs --sums <SHA256SUMS>    every listed file exists next to the sums file with that sha256
//   node tools/infra/check-jar.mjs --control              planted faults on tiny jars built with the JDK `jar` tool
// Checks: mods.toml carries modId="bibliocraft" and displayName="Bibliocraft Legacy"; reobfuscated (no Mojang-named member of a net.minecraft / com.mojang class is referenced by any class; read from the
// constant pool and judged against the tsrg), Seam Kit jarJar-ed with [0.1,0.2), LICENSE_<mod name> with the upstream copyright,
// mods.toml credits and a concrete version, no test or dev classes, and no username or local path anywhere in any entry.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { needles, parseGradleProps, read, repoRoot, reportControl, rmDir, scanBuffer, sha256File, tmpDir } from './lib.mjs';

const MC_OWNER = /^(net\/minecraft\/|com\/mojang\/)/;

// Minimal class-file reader. Returns { name, supers: [super, ...interfaces], refs: [{owner, name, desc, method}] }.
export function classInfo(buf) {
  if (buf.readUInt32BE(0) !== 0xcafebabe) throw new Error('not a class file');
  const n = buf.readUInt16BE(8);
  const utf = new Array(n);
  const cls = new Array(n);
  const nat = new Array(n);
  const refs = [];
  let o = 10;
  for (let i = 1; i < n; i++) {
    const tag = buf[o];
    switch (tag) {
      case 1: { const len = buf.readUInt16BE(o + 1); utf[i] = buf.toString('utf8', o + 3, o + 3 + len); o += 3 + len; break; }
      case 3: case 4: o += 5; break;
      case 5: case 6: o += 9; i++; break;
      case 7: cls[i] = buf.readUInt16BE(o + 1); o += 3; break;
      case 8: case 16: case 19: case 20: o += 3; break;
      case 9: case 10: case 11: refs.push([buf.readUInt16BE(o + 1), buf.readUInt16BE(o + 3), tag !== 9]); o += 5; break;
      case 12: nat[i] = [buf.readUInt16BE(o + 1), buf.readUInt16BE(o + 3)]; o += 5; break;
      case 15: o += 4; break;
      case 17: case 18: o += 5; break;
      default: throw new Error(`unknown constant tag ${tag}`);
    }
  }
  const cname = (idx) => (idx ? utf[cls[idx]] : null);
  const name = cname(buf.readUInt16BE(o + 2));
  const sup = cname(buf.readUInt16BE(o + 4));
  const icount = buf.readUInt16BE(o + 6);
  const supers = sup ? [sup] : [];
  for (let k = 0; k < icount; k++) supers.push(cname(buf.readUInt16BE(o + 8 + 2 * k)));
  // fields and methods tables: [{ name, desc, access }]
  let q = o + 8 + 2 * icount;
  const members = () => {
    const out = [];
    const cnt = buf.readUInt16BE(q); q += 2;
    for (let k = 0; k < cnt; k++) {
      out.push({ access: buf.readUInt16BE(q), name: utf[buf.readUInt16BE(q + 2)], desc: utf[buf.readUInt16BE(q + 4)] });
      const ac = buf.readUInt16BE(q + 6); q += 8;
      for (let a = 0; a < ac; a++) q += 6 + buf.readUInt32BE(q + 2);
    }
    return out;
  };
  const fields = members();
  const methods = members();
  return { name, supers, fields, methods, refs: refs.map(([c, t, method]) => ({ owner: utf[cls[c]], name: utf[nat[t][0]], desc: utf[nat[t][1]], method })) };
}

// Mojang-named members in the tsrg, keyed by owner. Methods: `owner.name(desc)`; fields (the tsrg gives no descriptor): `owner.name`.
// Only members whose intermediate name is m_/f_ and differs from the named one count.
export function namedMembers(tsrgText) {
  const set = new Set();
  let owner = null;
  for (const line of tsrgText.split(/\r?\n/)) {
    if (!line) continue;
    if (!line.startsWith('\t')) { owner = line.split(' ')[0]; continue; }
    const parts = line.trim().split(' ');
    const inter = parts[parts.length - 1];
    if (!/^[mf]_\d+_$/.test(inter) || parts[0] === inter) continue;
    set.add(parts.length === 3 ? `${owner}.${parts[0]}${parts[1]}` : `${owner}.${parts[0]}`);
  }
  return set;
}

// does the reference resolve (through the class chain: superclass first, then interfaces) to a Mojang-named member?
// Walks the class chain from the owner (superclass first, then interfaces). A mod class that declares the member itself ends the
// walk when it is a field (the mod's own field shadows the Minecraft one, e.g. ToggleableSlot.container) or a private or static
// method; a non-private, non-static method is an override of the Minecraft method and the walk goes on (so it is still flagged).
// `declared(c)` returns the class info of a mod class, or null for a Minecraft class.
export function mojangNamed(ref, named, supersOf, declared = () => null) {
  const key = (owner) => (ref.method ? `${owner}.${ref.name}${ref.desc}` : `${owner}.${ref.name}`);
  const seen = new Set();
  const walk = (c) => {
    if (!c || seen.has(c)) return false;
    seen.add(c);
    const info = declared(c);
    if (info) {
      if (ref.method) { const m = info.methods.find((x) => x.name === ref.name && x.desc === ref.desc); if (m && (m.access & 0x000a)) return false; }
      else if (info.fields.some((f) => f.name === ref.name)) return false;
    }
    if (named.has(key(c))) return true;
    return (supersOf(c) || []).some(walk);
  };
  return walk(ref.owner);
}

// owner -> [super, ...interfaces] for the mod's own classes (read from the extracted jar) and for Minecraft's (from a jar)
export function modClasses(dir) {
  const cache = new Map();
  return (c) => {
    if (!cache.has(c)) { const f = path.join(dir, c + '.class'); cache.set(c, fs.existsSync(f) ? classInfo(fs.readFileSync(f)) : null); }
    return cache.get(c);
  };
}
export const modSupers = (dir) => { const m = modClasses(dir); return (c) => m(c)?.supers ?? null; };

// a tiny zip reader (central directory + inflateRaw), so the Minecraft jar need not be unpacked
export function zipReader(file) {
  const buf = fs.readFileSync(file);
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    entries.set(buf.toString('utf8', p + 46, p + 46 + nlen), { method: buf.readUInt16LE(p + 10), csize: buf.readUInt32LE(p + 20), off: buf.readUInt32LE(p + 42) });
    p += 46 + nlen + xlen + clen;
  }
  return (name) => {
    const en = entries.get(name);
    if (!en) return null;
    const start = en.off + 30 + buf.readUInt16LE(en.off + 26) + buf.readUInt16LE(en.off + 28);
    const raw = buf.subarray(start, start + en.csize);
    return en.method === 0 ? raw : zlib.inflateRawSync(raw);
  };
}
export function mcSupers(jarFile) {
  const read = zipReader(jarFile);
  const cache = new Map();
  return (c) => {
    if (!MC_OWNER.test(c)) return null;
    if (!cache.has(c)) { const b = read(c + '.class'); cache.set(c, b ? classInfo(b).supers : null); }
    return cache.get(c);
  };
}

function listFiles(dir) { return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).replace(/\\/g, '/')); }

export function judgeDir(dir, opts) {
  const p = [];
  const files = listFiles(dir);
  const has = (re) => files.some((f) => re.test(f));
  const classes = files.filter((f) => f.endsWith('.class'));
  if (!classes.length) p.push('the jar holds no class files');
  const named = opts.named;
  const declared = modClasses(dir);
  const supersOf = (c) => declared(c)?.supers || (opts.mcSupers ? opts.mcSupers(c) : null);
  const bad = new Set();
  for (const f of classes) {
    if (f.startsWith('META-INF/jarjar/')) continue;
    let info;
    try { info = classInfo(fs.readFileSync(path.join(dir, f))); } catch (e) { p.push(`${f}: unreadable class (${e.message})`); continue; }
    for (const r of info.refs) if (MC_OWNER.test(r.owner) || declared(r.owner)) { if (mojangNamed(r, named, supersOf, declared)) bad.add(`${f} -> ${r.owner}.${r.name}`); }
  }
  if (bad.size) p.push(`not reobfuscated: ${bad.size} Mojang-named reference(s), first: ${[...bad].slice(0, 3).join('; ')}`);
  const jj = files.filter((f) => /^META-INF\/jarjar\/.*seamkit.*forge.*\.jar$/i.test(f));
  if (!jj.length) p.push('no seamkit-forge jar under META-INF/jarjar');
  const meta = files.includes('META-INF/jarjar/metadata.json') ? fs.readFileSync(path.join(dir, 'META-INF/jarjar/metadata.json'), 'utf8') : '';
  if (!/seamkit/i.test(meta) || !meta.includes('[0.1,0.2)')) p.push('META-INF/jarjar/metadata.json does not pin seamkit to [0.1,0.2)');
  const lic = files.find((f) => /^LICENSE_/.test(f));
  if (!lic) p.push('no LICENSE_<mod name> file in the jar root');
  else if (!/Copyright \(c\) 2023 MinecraftschurliMods/.test(fs.readFileSync(path.join(dir, lic), 'utf8'))) p.push(`${lic} lacks the upstream copyright line`);
  const toml = files.includes('META-INF/mods.toml') ? fs.readFileSync(path.join(dir, 'META-INF/mods.toml'), 'utf8') : '';
  if (!toml) p.push('no META-INF/mods.toml');
  else {
    if (/\$\{/.test(toml)) p.push('mods.toml still holds an unexpanded ${...}');
    if (!/modId\s*=\s*"bibliocraft"/.test(toml)) p.push('mods.toml modId is not "bibliocraft"');
    if (!/displayName\s*=\s*"Bibliocraft Legacy"/.test(toml)) p.push('mods.toml displayName is not "Bibliocraft Legacy"');
    if (!/Nuchaz/.test(toml)) p.push('mods.toml does not credit Nuchaz');
    if (!/Unofficial 1\.20\.1 port/.test(toml)) p.push('mods.toml is not marked "Unofficial 1.20.1 port"');
    if (!/version\s*=\s*"1\.20\.1-\d/.test(toml)) p.push('mods.toml has no concrete 1.20.1-… version');
  }
  if (has(/(^|\/)(test|gametest)\//i) && classes.some((f) => /\/(test|gametest)\//i.test(f))) p.push('the jar holds test classes');
  if (classes.some((f) => /Dev[A-Z]\w*\.class$|\/dev\//.test(f))) p.push('the jar holds dev-only classes');
  const ns = needles();
  const leaks = [];
  for (const f of files) { const h = scanBuffer(fs.readFileSync(path.join(dir, f)), f, ns); if (h.length) leaks.push(`${f}: ${h.join(', ')}`); }
  if (leaks.length) p.push(`username or local path in the jar: ${leaks.slice(0, 3).join('; ')}`);
  return p;
}

function extract(jar, dest) {
  const r = spawnSync('jar', ['xf', path.resolve(jar)], { cwd: dest, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`jar xf failed: ${r.stderr || r.error}`);
}

function checkJar(jar) {
  const tsrg = path.join(repoRoot, 'forge/build/moddev/artifacts/namedToIntermediate.tsrg');
  if (!fs.existsSync(tsrg)) throw new Error('no tsrg mapping file: run :forge:createMinecraftArtifacts first');
  const named = namedMembers(fs.readFileSync(tsrg, 'utf8'));
  const art = path.join(repoRoot, 'forge/build/moddev/artifacts');
  const fv = parseGradleProps(read('gradle.properties')).forge_version;
  if (!fv) throw new Error('forge_version is not set in gradle.properties');
  const mcJar = [`forge-1.20.1-${fv}.jar`, `forge-1.20.1-${fv}-merged.jar`].map((f) => path.join(art, f)).find((f) => fs.existsSync(f));
  if (!mcJar) throw new Error('no Minecraft jar in forge/build/moddev/artifacts to read the class chain from');
  const d = tmpDir('jar');
  try { extract(jar, d); return judgeDir(d, { named, mcSupers: mcSupers(mcJar) }); } finally { rmDir(d); }
}

export function checkSums(sums) {
  if (!fs.existsSync(sums)) return [`no file ${sums}`];
  const bad = [];
  let n = 0;
  for (const line of fs.readFileSync(sums, 'utf8').split(/\r?\n/).filter(Boolean)) {
    const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line);
    if (!m) { bad.push(`unreadable line: ${line.slice(0, 60)}`); continue; }
    const f = path.join(path.dirname(sums), m[2]);
    n++;
    if (!fs.existsSync(f)) bad.push(`${m[2]}: missing`);
    else if (sha256File(f) !== m[1]) bad.push(`${m[2]}: sha256 differs`);
  }
  if (!n) bad.push('the sums file lists no files');
  return bad;
}

// ---- control: build canned jars with the JDK jar tool -------------------------------------------------------------------
// A hand-built class file: this class `thisName` extends `superName` and holds one Methodref owner.name desc.
function classWithRef(owner, name, desc = '()V', thisName = 'com/example/C', superName = 'java/lang/Object', decl = {}) {
  const u = (t) => { const x = Buffer.from(t, 'utf8'); const h = Buffer.alloc(3); h[0] = 1; h.writeUInt16BE(x.length, 1); return Buffer.concat([h, x]); };
  const c = (i) => { const x = Buffer.alloc(3); x[0] = 7; x.writeUInt16BE(i, 1); return x; };
  const nt = Buffer.alloc(5); nt[0] = 12; nt.writeUInt16BE(5, 1); nt.writeUInt16BE(6, 3);
  const mr = Buffer.alloc(5); mr[0] = decl.fieldRef ? 9 : 10; mr.writeUInt16BE(4, 1); mr.writeUInt16BE(7, 3);
  // 1 utf this, 2 class this, 3 utf owner, 4 class owner, 5 utf name, 6 utf desc, 7 NameAndType, 8 Methodref, 9 utf super, 10 class super,
  // then 2 utf entries (name, descriptor) for each declared field and method: { fields: [{name, desc, access}], methods: [...] }
  const fields = decl.fields || [];
  const methods = decl.methods || [];
  const extra = [];
  const table = (list) => { const t = Buffer.alloc(2); t.writeUInt16BE(list.length, 0); const rows = list.map((m) => { const idx = 11 + extra.length; extra.push(u(m.name), u(m.desc)); const r = Buffer.alloc(8); r.writeUInt16BE(m.access, 0); r.writeUInt16BE(idx, 2); r.writeUInt16BE(idx + 1, 4); return r; }); return Buffer.concat([t, ...rows]); };
  const ft = table(fields);
  const mt = table(methods);
  const pool = Buffer.concat([u(thisName), c(1), u(owner), c(3), u(name), u(desc), nt, mr, u(superName), c(9), ...extra]);
  const head = Buffer.alloc(10); head.writeUInt32BE(0xcafebabe, 0); head.writeUInt16BE(65, 6); head.writeUInt16BE(11 + extra.length, 8);
  const t1 = Buffer.alloc(8); t1.writeUInt16BE(0x21, 0); t1.writeUInt16BE(2, 2); t1.writeUInt16BE(10, 4);
  return Buffer.concat([head, pool, t1, ft, mt, Buffer.alloc(2)]);
}

const TOML = 'description="Unofficial 1.20.1 port. Port of the mod by Nuchaz."\n[[mods]]\nmodId="bibliocraft"\ndisplayName="Bibliocraft Legacy"\nversion="1.20.1-1.6.6-port.1"\n';
function buildGoodTree(dir) {
  const w = (rel, data) => { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
  w('com/example/Good.class', classWithRef('net/minecraft/world/level/block/Block', 'm_49966_', '()Lx;', 'com/example/Good'));
  w('LICENSE_Bibliocraft Legacy', 'MIT License\n\nCopyright (c) 2023 MinecraftschurliMods\n');
  w('META-INF/mods.toml', TOML);
  w('META-INF/jarjar/seamkit-forge-0.1.0.jar', 'x');
  w('META-INF/jarjar/metadata.json', '{"jars":[{"identifier":{"group":"x","artifact":"seamkit-forge"},"version":{"range":"[0.1,0.2)"}}]}');
}

function controlRun() {
  // a canned tsrg: Block.defaultBlockState and Block.getName are mapped; DyeColor.values is not (the name exists under other owners);
  // Item.getName maps too (a name that collides across owners); values is mapped only on Item (DyeColor.values is not)
  const cannedTsrg = [
    'net/minecraft/world/level/block/Block net/minecraft/world/level/block/Block',
    '\tdefaultBlockState ()Lnet/minecraft/world/level/block/state/BlockState; m_49966_',
    '\tgetName ()Lnet/minecraft/network/chat/MutableComponent; m_49954_',
    '\tPROPERTY f_1_',
    '\tsame same',
    'net/minecraft/world/item/Item net/minecraft/world/item/Item',
    '\tvalues ()[Lnet/minecraft/world/item/Item; m_222_',
    'net/minecraft/world/item/DyeColor net/minecraft/world/item/DyeColor',
    '\tvalues ()[Lnet/minecraft/world/item/DyeColor; values',
    '',
  ].join('\n');
  const named = namedMembers(cannedTsrg);
  const BLOCK = 'net/minecraft/world/level/block/Block';
  const chain = (c) => ({ 'net/minecraft/world/level/block/SlabBlock': [BLOCK] })[c] || null;
  const results = [];
  const base = tmpDir('jarctl');
  try {
    const trial = (label, mutate, expectFail) => {
      const d = path.join(base, label.replace(/\W+/g, '_'));
      fs.mkdirSync(d, { recursive: true });
      buildGoodTree(d);
      mutate(d);
      const problems = judgeDir(d, { named, mcSupers: chain });
      return expectFail ? problems.length > 0 : problems.length === 0;
    };
    const cls = (d, owner, name, desc, thisName = 'com/example/Good', sup) => fs.writeFileSync(path.join(d, 'com/example/Good.class'), classWithRef(owner, name, desc, thisName, sup));
    const toml = (d, text) => fs.writeFileSync(path.join(d, 'META-INF/mods.toml'), text);
    results.push(['a canned good jar tree passes', trial('good', () => {}, false)]);
    results.push(['the LICENSE file removed is refused', trial('nolic', (d) => fs.rmSync(path.join(d, 'LICENSE_Bibliocraft Legacy')), true)]);
    results.push(['a class referencing a Mojang-named member (owner, name and descriptor match the tsrg) is refused', trial('mojang', (d) => cls(d, BLOCK, 'defaultBlockState', '()Lnet/minecraft/world/level/block/state/BlockState;'), true)]);
    results.push(['a Mojang-named call made through the mod\'s own subclass of an MC class is refused (class chain resolved)', trial('subclass', (d) => { fs.writeFileSync(path.join(d, 'com/example/MyBlock.class'), classWithRef('java/lang/Object', 'm_1_', '()V', 'com/example/MyBlock', 'net/minecraft/world/level/block/SlabBlock')); cls(d, 'com/example/MyBlock', 'defaultBlockState', '()Lnet/minecraft/world/level/block/state/BlockState;'); }, true)]);
    const SLOT = 'net/minecraft/world/inventory/Slot';
    named.add(`${SLOT}.container`);
    named.add(`${SLOT}.mayPlace(Lnet/minecraft/world/item/ItemStack;)Z`);
    const shadow = (d, ref, desc, decl, method) => { fs.writeFileSync(path.join(d, 'com/example/Good.class'), classWithRef('com/example/MySlot', ref, desc, 'com/example/Good', 'java/lang/Object', { fieldRef: decl.fieldRef })); fs.writeFileSync(path.join(d, 'com/example/MySlot.class'), classWithRef('java/lang/Object', 'x', '()V', 'com/example/MySlot', SLOT, decl)); };
    results.push(['a field declared by the mod class itself shadows the Minecraft field (ToggleableSlot.container) and passes', trial('shadow', (d) => shadow(d, 'container', 'Lnet/minecraft/world/Container;', { fieldRef: true, fields: [{ name: 'container', desc: 'Lnet/minecraft/world/Container;', access: 0x11 }] }), false)]);
    results.push(['the same field reference with no declaring mod class is refused (it reaches Slot.container)', trial('noshadow', (d) => shadow(d, 'container', 'Lnet/minecraft/world/Container;', { fieldRef: true }), true)]);
    results.push(['a method the mod class overrides (not private or static) is still refused; a private or static one stops the walk', trial('override', (d) => shadow(d, 'mayPlace', '(Lnet/minecraft/world/item/ItemStack;)Z', { methods: [{ name: 'mayPlace', desc: '(Lnet/minecraft/world/item/ItemStack;)Z', access: 0x1 }] }), true) && trial('staticmethod', (d) => shadow(d, 'mayPlace', '(Lnet/minecraft/world/item/ItemStack;)Z', { methods: [{ name: 'mayPlace', desc: '(Lnet/minecraft/world/item/ItemStack;)Z', access: 0x9 }] }), false) && trial('privmethod', (d) => shadow(d, 'mayPlace', '(Lnet/minecraft/world/item/ItemStack;)Z', { methods: [{ name: 'mayPlace', desc: '(Lnet/minecraft/world/item/ItemStack;)Z', access: 0x2 }] }), false)]);
    results.push(['DyeColor.values() (a name mapped on other owners only) passes', trial('values', (d) => cls(d, 'net/minecraft/world/item/DyeColor', 'values', '()[Lnet/minecraft/world/item/DyeColor;'), false)]);
    results.push(['a name that collides across owners (Item.getName is not Block.getName) passes', trial('collide', (d) => cls(d, 'net/minecraft/world/item/Item', 'getName', '()Lnet/minecraft/network/chat/MutableComponent;'), false)]);
    results.push(['a local user path inside an entry is refused', trial('path', (d) => fs.writeFileSync(path.join(d, 'leak.txt'), `built in ${needles().find((x) => x.includes('/')) || 'c:/users/someone'}/x`), true)]);
    results.push(['a wrong modId in mods.toml is refused', trial('modid', (d) => toml(d, TOML.replace('modId="bibliocraft"', 'modId="other"')), true)]);
    results.push(['a wrong displayName in mods.toml is refused', trial('dname', (d) => toml(d, TOML.replace('Bibliocraft Legacy', 'Something')), true)]);
    results.push(['the tsrg lookup keys on owner, name and descriptor (methods) and owner and name (fields)', named.has('net/minecraft/world/level/block/Block.defaultBlockState()Lnet/minecraft/world/level/block/state/BlockState;') && named.has('net/minecraft/world/level/block/Block.PROPERTY') && !named.has('net/minecraft/world/level/block/Block.same') && !named.has('net/minecraft/world/item/DyeColor.values()[Lnet/minecraft/world/item/DyeColor;') && named.size === 6]);
    const sd = path.join(base, 'sums'); fs.mkdirSync(sd); fs.writeFileSync(path.join(sd, 'a.jar'), 'one');
    const sumFile = path.join(sd, 'SHA256SUMS'); fs.writeFileSync(sumFile, `${sha256File(path.join(sd, 'a.jar'))}  a.jar\n`);
    results.push(['--sums passes a matching SHA256SUMS', checkSums(sumFile).length === 0]);
    fs.writeFileSync(path.join(sd, 'a.jar'), 'changed');
    results.push(['--sums refuses a file whose sha256 changed', checkSums(sumFile).length > 0]);
    const jarFile = path.join(base, 'good.jar');
    const gd = path.join(base, 'pack'); fs.mkdirSync(gd); buildGoodTree(gd);
    const mk = spawnSync('jar', ['cf', jarFile, '-C', gd, '.'], { encoding: 'utf8' });
    const ex = path.join(base, 'unpack'); fs.mkdirSync(ex);
    let ok = mk.status === 0;
    if (ok) { try { extract(jarFile, ex); ok = judgeDir(ex, { named, mcSupers: chain }).length === 0; } catch { ok = false; } }
    results.push(['a real jar made with the jar tool round-trips and passes', ok]);
    // the zip reader used for the Minecraft jar reads a real jar entry
    let zr = false;
    try { zr = zipReader(jarFile)('LICENSE_Bibliocraft Legacy')?.toString().includes('MinecraftschurliMods'); } catch { zr = false; }
    results.push(['the zip reader returns an entry of a real jar', !!zr]);
  } finally { rmDir(base); }
  return results;
}

function main() {
const argv = process.argv.slice(2);
const arg = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };

if (argv.includes('--control')) process.exit(reportControl('check-jar', controlRun(), 17));
if (argv.includes('--sums')) {
  const problems = checkSums(path.resolve(arg('--sums') || ''));
  if (problems.length) { console.log('SUMS FAILED\n' + problems.join('\n')); process.exit(1); }
  console.log(`SUMS OK ${fs.readFileSync(path.resolve(arg('--sums')), 'utf8').split(/\r?\n/).filter(Boolean).length} file(s)`);
  process.exit(0);
}
if (argv.includes('--release')) {
  try {
    let jar = arg('--release');
    if (!jar) {
      const dir = path.join(repoRoot, 'forge/build/libs');
      const jars = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.jar') && !/sources|dev|slim/.test(f)) : [];
      if (jars.length !== 1) throw new Error('expected exactly one release jar in forge/build/libs');
      jar = path.join(dir, jars[0]);
    }
    const problems = checkJar(jar);
    if (problems.length) { console.log('JAR FAILED\n' + problems.join('\n')); process.exit(1); }
    console.log(`JAR OK ${path.basename(jar)}`);
    process.exit(0);
  } catch (e) { console.log(`JAR FAILED ${e.message}`); process.exit(1); }
}
console.error('usage: node tools/infra/check-jar.mjs (--release [jar] | --sums <file> | --control)');
process.exit(2);
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
