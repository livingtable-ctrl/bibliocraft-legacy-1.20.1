// T6 nbt-keys: every Java class of the port reads and writes exactly the NBT keys its 1.21.1 original (git 52b2346) does.
//   node tools/port-helper/compare/nbt-keys.mjs --all                       every Java file of the upstream tree
//   node tools/port-helper/compare/nbt-keys.mjs --owns-from <GATES.md>      the files a ledger owns
//   node tools/port-helper/compare/nbt-keys.mjs --list <file>               print the keys of one file (upstream-form or forge/src path)
//   node tools/port-helper/compare/nbt-keys.mjs --plant <forge/src/... file>  rename one key in a temp copy; prints PLANTED CAUGHT
//   node tools/port-helper/compare/nbt-keys.mjs --control                   planted faults
//
// The keys of a class are the string values of
//   - `String X = "..."` constants (cross-file by simple name when a call uses a constant of another class),
//   - first arguments of CompoundTag calls (put*/get*/contains/remove/has*) that are a literal or such a constant,
//   - `fieldOf("...")` / `optionalFieldOf("...")` names (the key a codec writes into NBT),
//   - the serialized names of StringRepresentable enum constants (`NAME("value")`), which end up as NBT string values.
// The port must have the same set per file. Accepted exceptions live in nbt-keys-accepted.json (coordinator-owned).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { javaList, maskJava, ownedRels, ownsGlobs, parseArgs, plantEdit, portView, reportControl, rmDir, stripComments, tempPortRoot, tempUpstreamRoot, upstreamView, emit } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ACCEPTED = path.join(HERE, 'nbt-keys-accepted.json');
const CALLS = 'put|putBoolean|putByte|putShort|putInt|putLong|putFloat|putDouble|putString|putUUID|putByteArray|putIntArray|putLongArray|get|getBoolean|getByte|getShort|getInt|getLong|getFloat|getDouble|getString|getUUID|hasUUID|getByteArray|getIntArray|getLongArray|getList|getCompound|contains|remove|getTagType|merge';

export function constants(view, rels) {
  const perFile = new Map();
  const global = new Map();
  for (const rel of rels) {
    const text = view.read(rel);
    const own = new Map();
    for (const m of stripComments(text).matchAll(/\bString\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/g)) {
      own.set(m[1], m[2]);
      if (!global.has(m[1])) global.set(m[1], new Set());
      global.get(m[1]).add(m[2]);
    }
    perFile.set(rel, own);
  }
  return { perFile, global };
}

export function keysOf(text, own, global, modClasses = null) {
  const src = stripComments(text);
  const keys = new Set();
  const resolve = (id) => {
    if (own.has(id)) return [own.get(id)];
    const g = global.get(id);
    return g ? [...g] : [];
  };
  for (const [name, value] of own) if (/(_KEY|_TAG|KEY|TAG)$/.test(name)) keys.add(value);
  const call = new RegExp(`\\.(?:${CALLS})\\(\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([A-Za-z_][A-Za-z0-9_.]*))\\s*[,)]`, 'g');
  for (const m of src.matchAll(call)) {
    if (m[1] !== undefined) keys.add(m[1]);
    else { const id = m[2].split('.').pop(); for (const v of resolve(id)) keys.add(v); }
  }
  // `put(KEY, CodecUtil.encodeNbt(Owner.CODEC, ...))` ties the key to the codec that writes its value: a mod codec by name, a vanilla one as opaque
  for (const m of src.matchAll(/\.put\(\s*(?:"((?:[^"\\]|\\.)*)"|([A-Za-z_][A-Za-z0-9_.]*))\s*,\s*CodecUtil\.encodeNbt\(\s*([A-Za-z0-9_.]+)/g)) {
    const keysHere = m[1] !== undefined ? [m[1]] : resolve(m[2].split('.').pop());
    const owner = m[3].split('.')[0];
    const kind = modClasses && modClasses.has(owner) ? m[3] : 'opaque';
    for (const k of keysHere) keys.add(`${k}=>${kind}`);
  }
  for (const m of src.matchAll(/\b(?:fieldOf|optionalFieldOf|optionalFieldOf)\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(m[1]);
  if (/StringRepresentable|getSerializedName/.test(src)) {
    for (const m of src.matchAll(/^\s*[A-Z][A-Z0-9_]*\(\s*"((?:[^"\\]|\\.)*)"/gm)) keys.add(`enum:${m[1]}`);
  }
  return [...keys].sort();
}

function loadAccepted() {
  try { return JSON.parse(fs.readFileSync(ACCEPTED, 'utf8')); } catch { return {}; }
}

export function check(up, port, rels, { accepted = loadAccepted() } = {}) {
  const lines = [];
  const upConst = constants(up, javaList(up));
  const upMod = new Set(javaList(up).map((r) => path.basename(r, '.java')));
  const portRels = javaList(port);
  const portConst = constants(port, portRels);
  let compared = 0;
  for (const rel of rels) {
    const a = keysOf(up.read(rel), upConst.perFile.get(rel) || new Map(), upConst.global, upMod);
    const ptext = port.read(rel);
    if (ptext === null) {
      if (a.length) lines.push(`MISSING-FILE ${rel}: upstream keys ${JSON.stringify(a)}`);
      continue;
    }
    const b = keysOf(ptext, portConst.perFile.get(rel) || new Map(), portConst.global, upMod);
    compared++;
    const acc = accepted[`forge/${rel}`] || {};
    const lost = a.filter((k) => !b.includes(k) && !(acc.removed || []).includes(k));
    const extra = b.filter((k) => !a.includes(k) && !(acc.added || []).includes(k));
    if (lost.length || extra.length) lines.push(`KEYS-DIFFER ${rel.replace(/^src\/main\/java\/com\/github\/minecraftschurlimods\/bibliocraft\//, '')}: missing ${JSON.stringify(lost)} unexpected ${JSON.stringify(extra)}`);
  }
  return { lines, compared };
}

function plantFault(file) {
  const rel = file.replace(/\\/g, '/').replace(/^forge\//, '');
  const root = tempPortRoot([`forge/${rel}`]);
  try {
    const up = upstreamView();
    const upC = constants(up, javaList(up));
    const keys = keysOf(up.read(rel) || '', upC.perFile.get(rel) || new Map(), upC.global).filter((k) => !k.startsWith('enum:'));
    if (!keys.length) return { err: `no NBT key found in ${path.basename(rel)} to plant` };
    plantEdit(root, `forge/${rel}`, (t) => t.replace(`"${keys[0]}"`, `"${keys[0]}_planted"`));
    const r = check(up, portView(root), [rel], { accepted: {} });
    return { caught: r.lines.length > 0, root };
  } finally { rmDir(root); }
}

export function controlCase() {
  // returns [name, ok]: a renamed key of SwordPedestalBlockEntity must be caught, and the untouched copy must pass
  const f = 'src/main/java/com/github/minecraftschurlimods/bibliocraft/content/clock/ClockBlockEntity.java';
  const root = tempUpstreamRoot([f]);
  try {
    const up = upstreamView();
    const clean = check(up, portView(root), [f], { accepted: {} });
    plantEdit(root, `forge/${f}`, (t) => t.replace('"tick"', '"tick_sound"'));
    const bad = check(up, portView(root), [f], { accepted: {} });
    return ['a renamed NBT key', clean.lines.length === 0 && bad.lines.length > 0];
  } finally { rmDir(root); }
}

function main() {
  const a = parseArgs(process.argv.slice(2), ['owns-from', 'plant', 'list', 'port-root']);
  if (a.flags.has('control')) return reportControl('nbt-keys', [controlCase()]);
  if (a.vals.plant) {
    const r = plantFault(a.vals.plant);
    if (r.err) { console.log(`PLANT ERROR ${r.err}`); return 1; }
    console.log(r.caught ? 'PLANTED CAUGHT' : 'PLANTED MISSED');
    return r.caught ? 0 : 1;
  }
  const up = upstreamView();
  const port = portView(a.vals['port-root'] || undefined);
  if (a.vals.list) {
    const rel = a.vals.list.replace(/\\/g, '/').replace(/^forge\//, '');
    const c = constants(up, javaList(up));
    console.log(JSON.stringify(keysOf(up.read(rel) || '', c.perFile.get(rel) || new Map(), c.global)));
    return 0;
  }
  let rels;
  if (a.vals['owns-from']) rels = ownedRels(ownsGlobs(a.vals['owns-from']), javaList(up));
  else if (a.flags.has('all')) rels = javaList(up);
  else { console.log('usage: --all | --owns-from <GATES.md> | --plant <file> | --control'); return 2; }
  const r = check(up, port, rels);
  // a file that exists upstream but is gone from the port counts only when it held keys (MISSING-FILE above)
  return emit(r.lines, r.lines.length === 0, `NBT KEYS OK ${r.compared} files compared, ${rels.length} owned`, 'NBT KEYS');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
void maskJava;
