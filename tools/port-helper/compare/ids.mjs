// T6 ids: registry ids, config keys and payload ids (with directions) of the port equal the 1.21.1 original's (git 52b2346).
//   node tools/port-helper/compare/ids.mjs [--registry] [--config] [--payloads] (--all | --owns-from <GATES.md>)
//   node tools/port-helper/compare/ids.mjs --list              print the upstream facts
//   node tools/port-helper/compare/ids.mjs --plant <forge/src/... file>   rename one id in a temp copy; prints PLANTED CAUGHT
//   node tools/port-helper/compare/ids.mjs --control
// With none of the three kind flags, all three are checked.
//
// Scope (ruling R6-5, owner: static scan scoped honestly; the T17 runtime registry gate is the complete check):
//   SEEN: top-level UPPER_CASE declarations in init/ twin files (compared id by id); register-form counts in port-only owned files (any count is reported) and in twin files outside init/ (more than upstream is reported).
//   NOT SEEN (accepted by design): registrations in method bodies or static helpers of init/ twins, RegisterEvent listeners there, lowercase-named fields, method references such as forEach(ITEMS::register),
//   statically imported unqualified helpers, ids built by concatenation. This tool guards against mistakes in the listed forms; the T17 runtime gate is the complete check.
//
// Design note (ruling R6-4): the registration count is deliberately broad. Any `.register*(` call in a port-only owned file, or more of them in a twin file outside init/ than upstream has,
//   is reported, so it also counts calls that register no registry entry (a client event.register, MenuScreens.register, an event-bus register). It fails closed. A hit like that in a LATER
//   task's files is a known, accepted false alarm: bring it to the coordinator, who rules. A false alarm on T8's own tree would still be a finding (there is none).
//
// registry: per init/** class, the first string literal of every top-level declaration statement (`BOOKCASE = woodenBlock("bookcase", ...)`),
//   written `<Class>:<id>`; `registerSimpleBlockItem(BCBlocks.X)` takes the id of BCBlocks.X.
// config:   the names given to define*/push calls of BCConfig.
// payloads: every `bcLoc("<id>")` inside a `TYPE`/`ID` constant of a *Packet/*Payload class, with the direction the registrar gives it
//   (playToServer / playToClient / playBidirectional on NeoForge; TO_SERVER, TO_CLIENT or BIDIRECTIONAL words on a port registrar).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMark, loadRefs } from './codecs.mjs';
import { emit, javaList, maskJava, ownedRels, ownsGlobs, parseArgs, plantEdit, portView, reportControl, rmDir, stripComments, tempPortRoot, tempUpstreamRoot, upstreamView } from './lib.mjs';

const BASE = 'src/main/java/com/github/minecraftschurlimods/bibliocraft/';
const ID = /"([a-z0-9_]+)"/;

function topStatements(src) {
  const masked = maskJava(src);
  const out = [];
  let start = 0, paren = 0, brace = 0;
  for (let i = 0; i < masked.length; i++) {
    const c = masked[i];
    if (c === '(' || c === '[') paren++;
    else if (c === ')' || c === ']') paren--;
    else if (c === '{' && paren === 0) { brace++; start = i + 1; }
    else if (c === '}' && paren === 0) { brace--; start = i + 1; }
    else if (c === ';' && paren === 0) { out.push(src.slice(start, i + 1)); start = i + 1; }
  }
  return out.map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s && !/^(import|package)\b/.test(s));
}

export function registryFacts(view, rels) {
  const facts = new Set();
  const idOf = new Map(); // `Class.CONST` -> id, for derived item ids
  const decls = [];
  for (const rel of rels) {
    if (!rel.startsWith(`${BASE}init/`)) continue;
    const cls = path.basename(rel, '.java');
    for (const st of topStatements(stripComments(view.read(rel)))) {
      const m = /([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/.exec(st);
      if (!m) continue;
      const lit = ID.exec(m[2]);
      if (lit) { idOf.set(`${cls}.${m[1]}`, lit[1]); facts.add(`${cls}:${lit[1]}`); }
      else decls.push([cls, m[1], m[2]]);
    }
  }
  for (const [cls, name, expr] of decls) {
    // cond: a BCRegistries.* reference is the register holder (BCRegistries.ITEMS.registerSimpleBlockItem(BCBlocks.X)), never the block whose id the item takes
    const d = [...expr.matchAll(/\b(BC[A-Za-z]+\.[A-Z][A-Z0-9_]*)\b/g)].find((x) => !x[1].startsWith('BCRegistries.'));
    const derived = d ? idOf.get(d[1]) : undefined;
    facts.add(derived ? `${cls}:${derived}` : `${cls}:${name}(derived)`);
  }
  return facts;
}

export function configFacts(view, rels) {
  const facts = new Set();
  for (const rel of rels) {
    if (!/\/BCConfig\.java$/.test(rel)) continue;
    const src = stripComments(view.read(rel));
    for (const m of src.matchAll(/\.(define[A-Za-z]*|push)\(\s*"([^"]+)"/g)) facts.add(`${m[1].startsWith('define') ? 'define' : 'push'}:${m[2]}`);
  }
  return facts;
}

export function payloadFacts(view, rels, all) {
  const ids = new Map(); // class -> id
  for (const rel of all) {
    const cls = path.basename(rel, '.java');
    if (!/(Packet|Payload)$/.test(cls)) continue;
    const src = stripComments(view.read(rel) || '');
    const m = /\b(?:TYPE|ID)\b[^;=]*=[^;]*?bcLoc\(\s*"([^"]+)"/.exec(src) || /\b(?:TYPE|ID)\b[^;=]*=[^;]*?"([a-z0-9_]+)"/.exec(src);
    if (m && rels.includes(rel)) ids.set(cls, m[1]);
  }
  const dirs = new Map(), seen = new Map(); // seen: class -> every direction found (a second, different one is a conflict)
  const setDir = (cls, d) => { if (!seen.has(cls)) seen.set(cls, new Set()); seen.get(cls).add(d); dirs.set(cls, d); };
  for (const rel of all) {
    const src = stripComments(view.read(rel) || '');
    for (const cls of ids.keys()) {
      for (const m of src.matchAll(new RegExp(`(\\w+)\\(\\s*${cls}\\b[^;]*?(?:\\)|,|;)`, 'g'))) {
        const word = m[1];
        if (/toserver|to_server/i.test(word) || /^playToServer$/i.test(word)) setDir(cls, 'server');
        else if (/toclient|to_client/i.test(word)) setDir(cls, 'client');
        else if (/bidirectional|both/i.test(word)) setDir(cls, 'both');
      }
      if (!dirs.has(cls)) {
        const m = new RegExp(`\\b${cls}\\b[^;]{0,300}?\\b(PLAY_TO_SERVER|PLAY_TO_CLIENT|TO_SERVER|TO_CLIENT|BIDIRECTIONAL)\\b`).exec(src);
        if (m) setDir(cls, /SERVER/.test(m[1]) ? 'server' : /CLIENT/.test(m[1]) ? 'client' : 'both');
      }
      // Forge SimpleChannel: registerMessage(id, Cls.class, enc, dec, handler) with no Optional<NetworkDirection> is bidirectional
      if (!dirs.has(cls)) {
        const m = new RegExp(`registerMessage\\([^;]*?\\b${cls}\\.class\\b([^;]*?)\\);`).exec(src);
        if (m && !/NetworkDirection|Optional/.test(m[1])) setDir(cls, 'both');
      }
    }
  }
  const facts = new Set();
  for (const [cls, id] of ids) facts.add(`${cls}:${id}:${(seen.get(cls)?.size || 0) > 1 ? 'direction-conflict' : dirs.get(cls) || 'direction-unknown'}`);
  return facts;
}

// cond: a registry declaration that does not exist on 1.20.1 is accepted only with `// API-DIFF <AD-row> absent: <NAME>` in the port's class file.
// An accepted absence is not dropped: it is listed in `accepted` and printed as ACCEPTED-ABSENT (R18).
export const accepted = [];
function absentMark(x, port) {
  const m = /^registry (\w+):(\w+)\(derived\)$/.exec(x);
  if (!m || m[1] !== 'BCRegistries' || !port) return null; // cond: only a register holder of BCRegistries may be absent by an AD mark, never a tag or property constant
  const text = port.read(`${BASE}init/${m[1]}.java`);
  if (!text) return null;
  const mark = new RegExp(`API-DIFF\\s+(\\S+)\\s+absent:\\s*${m[2]}\\b`).exec(text);
  if (!mark) return null;
  return checkMark(mark[1], loadRefs()) ? null : mark[1];
}

function diff(label, a, b, lines, port) {
  for (const x of a) if (!b.has(x)) {
    const ref = label === 'registry' ? absentMark(`${label} ${x}`, port) : null;
    if (ref) accepted.push(`${label} ACCEPTED-ABSENT ${x} (${ref})`); else lines.push(`${label} MISSING ${x}`);
  }
  for (const x of b) if (!a.has(x)) lines.push(`${label} UNEXPECTED ${x}`);
}

// Any way to register something in this project or in Forge: a call whose name starts with register (any receiver, any argument: a literal id, a constant, a ResourceLocation),
// a RegisterEvent, a DeferredRegister or DeferredHolder, Registry.register*, and the BCItems helpers that register an item.
const REGISTRATION = [
  /\.\s*register(?!PayloadHandlers\b)\w*\s*\(/g, // registerPayloadHandlers is the port's own helper for the payload set, which the payloads check compares id by id and direction by direction
  /\bRegisterEvent\b/g,
  /\bDeferredRegister\b/g,
  /\bnew\s+\w*DeferredHolder\s*</g,
  /\bBCItems\s*\.\s*(?:item|simpleBlockItem)\s*\(/g,
];
export function registrationCount(text) {
  const masked = maskJava(stripComments(text));
  return REGISTRATION.reduce((n, re) => n + [...masked.matchAll(re)].length, 0);
}

// A port-only owned file (no upstream twin) holds no upstream fact, so any registration in it is an id the original does not have: one UNEXPECTED fact per file.
// A twin file outside init/ (registryFacts reads only init/) may hold as many registrations as its upstream twin and no more.
export function portOnlyRegistryFacts(view, rels, up = null) {
  const facts = new Set();
  for (const rel of rels) {
    const text = view.read(rel);
    if (text === null) continue;
    const n = registrationCount(text);
    const upText = up ? up.read(rel) : null;
    const base = upText === null ? 0 : registrationCount(upText);
    if (n > base) facts.add(`${path.basename(rel, '.java')}:${upText === null ? 'port-only registration' : 'extra registration'} x${n - base}`);
  }
  return facts;
}

export function check(up, port, rels, kinds, portOnly = []) {
  const lines = [];
  const upAll = javaList(up), portAll = javaList(port);
  const portRels = rels.filter((r) => port.read(r) !== null);
  const upScoped = rels;
  if (kinds.registry) {
    diff('registry', registryFacts(up, upScoped), registryFacts(port, portRels), lines, port);
    const twinsOutsideInit = portRels.filter((r) => !r.startsWith(`${BASE}init/`) && up.read(r) !== null);
    for (const x of portOnlyRegistryFacts(port, portOnly)) lines.push(`registry UNEXPECTED ${x}`);
    for (const x of portOnlyRegistryFacts(port, twinsOutsideInit, up)) lines.push(`registry UNEXPECTED ${x}`);
  }
  if (kinds.config) diff('config', configFacts(up, upScoped), configFacts(port, portRels), lines);
  if (kinds.payloads) {
    const pUp = payloadFacts(up, upScoped, upAll);
    const pPort = payloadFacts(port, portRels, portAll);
    diff('payloads', pUp, pPort, lines);
    for (const f of pPort) if (f.endsWith(':direction-unknown')) lines.push(`payloads DIRECTION-UNKNOWN ${f} (the port registrar names no direction this tool knows; ask the coordinator to extend ids.mjs)`);
  }
  return lines;
}

const ALL = { registry: true, config: true, payloads: true };

function plantFault(file) {
  const rel = file.replace(/\\/g, '/').replace(/^forge\//, '');
  const root = tempPortRoot([`forge/${rel}`]);
  try {
    const up = upstreamView();
    const m = ID.exec(up.read(rel).replace(/^[\s\S]*?(?=\b[A-Z][A-Z0-9_]*\s*=\s*\w+\()/, ''));
    if (!m) return { err: `no id found in ${path.basename(rel)}` };
    plantEdit(root, `forge/${rel}`, (t) => t.replace(`"${m[1]}"`, `"${m[1]}_planted"`));
    const lines = check(up, portView(root), [rel], ALL);
    return { caught: lines.length > 0 };
  } finally { rmDir(root); }
}

// the same packet registered to the server in one file and to the client in another: direction-conflict, never the last match
export function conflictCase() {
  const files = { 'a/FooPacket.java': 'class FooPacket { static final Type TYPE = new Type(bcLoc("foo")); }', 'a/Net1.java': 'x.playToServer(FooPacket.TYPE, c, h);', 'a/Net2.java': 'x.playToClient(FooPacket.TYPE, c, h);' };
  const view = { read: (r) => files[r] ?? null };
  const facts = payloadFacts(view, ['a/FooPacket.java'], Object.keys(files));
  const one = payloadFacts({ read: (r) => (r === 'a/Net2.java' ? '' : files[r] ?? null) }, ['a/FooPacket.java'], Object.keys(files));
  return ['a payload registered in two directions', [...facts].some((x) => x.endsWith(':direction-conflict')) && [...one].some((x) => x.endsWith(':server'))];
}

// cond: (1) a BCRegistries-based item declaration resolves to the block id; (2) an unmarked absent registry fails, a marked one is accepted and stays listed.
export function derivedAndAbsentCases() {
  const view = (files) => ({ read: (r) => files[r] ?? null, list: () => Object.keys(files) });
  const b = `${BASE}init/BCBlocks.java`, i = `${BASE}init/BCItems.java`, r = `${BASE}init/BCRegistries.java`;
  const blocks = 'interface BCBlocks { Object X = BCRegistries.BLOCKS.register("thing", () -> null); }';
  const items = 'interface BCItems { Object Y = BCRegistries.ITEMS.registerSimpleBlockItem(BCBlocks.X); }';
  const facts = registryFacts(view({ [b]: blocks, [i]: items }), [b, i]);
  const resolves = facts.has('BCItems:thing') && ![...facts].some((f) => f.endsWith('(derived)'));
  const upReg = 'class BCRegistries { static final Object DATA_COMPONENTS = DeferredRegister.createDataComponents(MOD); }';
  const up = view({ [r]: upReg });
  const run = (portText) => { accepted.length = 0; const l = check(up, view({ [r]: portText }), [r], { registry: true }); return { l, a: [...accepted] }; };
  const none = run('class BCRegistries { }');
  const marked = run('class BCRegistries { // API-DIFF AD-C2 absent: DATA_COMPONENTS\n }');
  accepted.length = 0;
  const upTags = view({ [`${BASE}init/BCTags.java`]: 'class BCTags { static final Object SEAT = tag(MOD); }' });
  accepted.length = 0;
  const tagAbsent = check(upTags, view({ [`${BASE}init/BCTags.java`]: 'class BCTags { // API-DIFF AD-C2 absent: SEAT\n }' }), [`${BASE}init/BCTags.java`], { registry: true });
  accepted.length = 0;
  // cond: a registration planted in a port-only owned file (no upstream twin) must fail the registry check; a port-only file without one must pass.
  const po = `${BASE}init/LootTableConditions.java`;
  const poUp = view({});
  const poClean = check(poUp, view({ [po]: 'class LootTableConditions { static void f() { } }' }), [], { registry: true }, [po]);
  const poBad = check(poUp, view({ [po]: 'class LootTableConditions { static final Object X = BCRegistries.ITEMS.register("planted", () -> null); }' }), [], { registry: true }, [po]);
  // cond: the other usual registration forms are caught too (an item helper, a holder constructor, a DeferredRegister of its own, a register call in a twin file outside init/).
  const planted = (text) => check(poUp, view({ [po]: `class LootTableConditions { ${text} }` }), [], { registry: true }, [po]);
  const formA = planted('static final Object X = BCItems.item("planted", Item::new);');
  const formB = planted('static final Object X = new ColoredDeferredHolder<>(BCRegistries.ITEMS, "planted", c -> null);');
  const formD = planted('static final Object R = DeferredRegister.create(ForgeRegistries.ITEMS, "x"); static void f() { R.register("planted", () -> null); }');
  const formE = planted('static void f(RegisterEvent e) { e.register(ForgeRegistries.Keys.ITEMS, h -> h.register(new ResourceLocation("bibliocraft", "planted"), null)); }');
  const formF = planted('static void f() { ForgeRegistries.ITEMS.register(new ResourceLocation("bibliocraft", "planted"), null); }');
  const formG = planted('static void f() { ITEMS.register(NAME, () -> null); }');
  const formH = planted('static void f() { Registry.registerForHolder(BuiltInRegistries.ITEM, loc, null); }');
  const twin = `${BASE}BCEventHandler.java`;
  const twinUp = view({ [twin]: 'class BCEventHandler { void f() { } }' });
  const formC = check(twinUp, view({ [twin]: 'class BCEventHandler { void f() { BCRegistries.ITEMS.register("planted", () -> null); } }' }), [twin], { registry: true });
  const twinSame = check(twinUp, view({ [twin]: 'class BCEventHandler { void f() { } }' }), [twin], { registry: true });
  accepted.length = 0;
  return [['a registration in a port-only owned file', poClean.length === 0 && poBad.length > 0], ['an item helper in a port-only owned file', formA.length > 0], ['a holder constructor in a port-only owned file', formB.length > 0], ['a register call in a twin file outside init', formC.length > 0 && twinSame.length === 0], ['a DeferredRegister of its own in a port-only owned file', formD.length > 0], ['a RegisterEvent handler in a port-only owned file', formE.length > 0], ['a ForgeRegistries register call in a port-only owned file', formF.length > 0], ['a register call on a constant with a non-literal id in a port-only owned file', formG.length > 0], ['a registerForHolder call in a port-only owned file', formH.length > 0], ['an absent mark on a tag constant', tagAbsent.length > 0], ['a BCRegistries-based derived id', resolves], ['an absent registry without a mark', none.l.length > 0], ['an absent registry with an AD mark', marked.l.length === 0 && marked.a.length === 1]];
}

export function controlCase() {
  const f = `${BASE}init/BCBlocks.java`;
  const root = tempUpstreamRoot([f]);
  try {
    const up = upstreamView();
    const clean = check(up, portView(root), [f], { registry: true });
    plantEdit(root, `forge/${f}`, (t) => t.replace('"bookcase"', '"bookcase_renamed"'));
    const bad = check(up, portView(root), [f], { registry: true });
    return ['a renamed registry id', clean.length === 0 && bad.length > 0];
  } finally { rmDir(root); }
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['owns-from', 'plant', 'port-root']);
  if (a.flags.has('control')) return reportControl('ids', [controlCase(), ...derivedAndAbsentCases()]);
  if (a.vals.plant) {
    const r = plantFault(a.vals.plant);
    if (r.err) { console.log(`PLANT ERROR ${r.err}`); return 1; }
    console.log(r.caught ? 'PLANTED CAUGHT' : 'PLANTED MISSED');
    return r.caught ? 0 : 1;
  }
  const up = upstreamView();
  if (a.flags.has('list')) {
    const rels = javaList(up);
    for (const f of registryFacts(up, rels)) console.log(`registry ${f}`);
    for (const f of configFacts(up, rels)) console.log(`config ${f}`);
    for (const f of payloadFacts(up, rels, rels)) console.log(`payloads ${f}`);
    return 0;
  }
  const kinds = { registry: a.flags.has('registry'), config: a.flags.has('config'), payloads: a.flags.has('payloads') };
  if (!kinds.registry && !kinds.config && !kinds.payloads) Object.assign(kinds, ALL);
  const port = portView(a.vals['port-root'] || undefined);
  let rels;
  if (a.vals['owns-from']) rels = ownedRels(ownsGlobs(a.vals['owns-from']), javaList(up));
  else if (a.flags.has('all')) rels = javaList(up);
  else { console.log('usage: [--registry] [--config] [--payloads] (--all | --owns-from <GATES.md>) | --plant <file> | --control'); return 2; }
  const portOnly = a.vals['owns-from'] ? ownedRels(ownsGlobs(a.vals['owns-from']), javaList(port)).filter((r) => !javaList(up).includes(r)) : [];
  const lines = check(up, port, rels, kinds, portOnly);
  const names = ['registry', 'config', 'payloads'].filter((k) => kinds[k]).join(', ');
  for (const l of accepted) console.log(l);
  return emit(lines, lines.length === 0, `IDS OK ${names}`, 'IDS');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
