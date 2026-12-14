// T9 capability rules (coordinator rulings R5-26 and R5-27), a static check of the port's Java source.
//   R5-26: BCUtil.tryInsert reaches an entity's item handler only through ContainerEntity (NeoForge's ENTITY_AUTOMATION covers the chest boat,
//          the chest minecart and the hopper minecart; mob and player equipment slots are never targets: an insert aimed at a zombie does nothing).
//   R5-27: BCBlockEntity has a protected exposesItemCapability() that returns true by default, and getCapability(ITEM_HANDLER, side) honours it;
//          the only other class that declares it is PrintingTableBlockEntity (T13), and it returns false there.
// A live insert into a zombie needs a running game; that belongs to T17's GameTests. This check reads source text only.
//   node tools/port-helper/capabilities/check.mjs             check the port's files
//   node tools/port-helper/capabilities/check.mjs --control   planted faults: each must be caught; the clean source must pass
// Each refusal line below is marked `// cond:<name>`; tools/infra/mutation-sweep.mjs deletes them one at a time and the control must then fail.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.env.SWEEP_ORIGIN_DIR || HERE, '..', '..', '..');
const SRC = 'forge/src/main/java/com/github/minecraftschurlimods/bibliocraft';
const UTIL = `${SRC}/util/BCUtil.java`;
const BE = `${SRC}/util/block/BCBlockEntity.java`;
const ALLOWED_OVERRIDE = 'PrintingTableBlockEntity.java';

const strip = (t) => t.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, '');
function body(text, name) { // the body of the first method declaration called name
  const m = new RegExp(`\\b${name}\\s*\\([^)]*\\)\\s*(?:throws [\\w., ]+)?\\{`).exec(text);
  if (!m) return null;
  let depth = 1, i = m.index + m[0].length;
  const start = i;
  for (; i < text.length && depth > 0; i++) { if (text[i] === '{') depth++; else if (text[i] === '}') depth--; }
  return text.slice(start, i - 1);
}

export function checkUtil(raw) {
  const problems = [];
  const t = strip(raw);
  const b = body(t, 'tryInsert') ?? '';
  const loop = /for\s*\(\s*Entity\s+entity\s*:[^)]*\)\s*\{([\s\S]*)/.exec(b)?.[1] ?? '';
  const lookup = loop.search(/entity\.getCapability\s*\(/);
  if (lookup < 0) problems.push('no entity.getCapability lookup in the entity loop'); // cond:entity-lookup
  const guard = loop.search(/if\s*\(\s*!\s*\(\s*entity\s+instanceof\s+ContainerEntity\s*\)\s*\)\s*continue\s*;/);
  if (guard < 0 || (lookup >= 0 && guard > lookup)) problems.push('the entity lookup is not guarded by "!(entity instanceof ContainerEntity)" with continue'); // cond:container-guard
  if (/ENTITY_AUTOMATION|ForgeCapabilities\.ITEM_HANDLER[^;]*\bzombie\b/i.test(b)) problems.push('a 1.21 capability name or a mob target in tryInsert'); // cond:no-121-name
  if (!/import\s+net\.minecraft\.world\.entity\.vehicle\.ContainerEntity\s*;/.test(t)) problems.push('ContainerEntity is not the vanilla one (net.minecraft.world.entity.vehicle)'); // cond:vanilla-import
  return problems;
}

export function checkBlockEntity(raw) {
  const problems = [];
  const t = strip(raw);
  const hook = body(t, 'exposesItemCapability');
  const declared = /protected\s+boolean\s+exposesItemCapability\s*\(/.test(t) && hook !== null;
  if (!declared) problems.push('BCBlockEntity has no protected boolean exposesItemCapability()'); // cond:hook-exists
  if (declared && hook.replace(/\s+/g, '') !== 'returntrue;') problems.push('the default exposesItemCapability() must be exactly "return true;"'); // cond:default-true
  const get = body(t, 'getCapability') ?? '';
  if (!/cap\s*==\s*ForgeCapabilities\.ITEM_HANDLER\s*&&\s*exposesItemCapability\s*\(\s*\)/.test(get)) problems.push('getCapability does not test exposesItemCapability() together with ITEM_HANDLER'); // cond:honours-hook
  return problems;
}

export function checkOverrides(files) { // files: [{name, text}] every Java file of the port that is not BCBlockEntity
  const problems = [];
  for (const f of files) {
    const t = strip(f.text);
    const getCap = body(t, 'getCapability');
    if (getCap !== null && /\bITEM_HANDLER\b/.test(getCap)) problems.push(`${f.name}: getCapability must not handle ITEM_HANDLER (only BCBlockEntity does, behind exposesItemCapability())`); // cond:no-item-handler-elsewhere
    if (!/\bexposesItemCapability\s*\(/.test(t)) continue;
    const b = body(t, 'exposesItemCapability');
    const printing = path.basename(f.name) === ALLOWED_OVERRIDE;
    if (!printing) problems.push(`${f.name}: only ${ALLOWED_OVERRIDE} may declare exposesItemCapability()`); // cond:override-only-printing
    if (printing && (b === null || b.replace(/\s+/g, '') !== 'returnfalse;')) problems.push(`${f.name}: the override must be exactly "return false;"`); // cond:override-false
  }
  return problems;
}

function javaFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) javaFiles(p, out); else if (e.name.endsWith('.java')) out.push(p);
  }
  return out;
}
const readPort = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
function others() {
  return javaFiles(path.join(ROOT, 'forge/src')).filter((p) => !p.endsWith('BCBlockEntity.java')).map((p) => ({ name: path.relative(ROOT, p).split(path.sep).join('/'), text: fs.readFileSync(p, 'utf8') }));
}

function check() {
  return [...checkUtil(readPort(UTIL)).map((p) => `BCUtil: ${p}`), ...checkBlockEntity(readPort(BE)).map((p) => `BCBlockEntity: ${p}`), ...checkOverrides(others())];
}

function control() {
  const util = readPort(UTIL), be = readPort(BE);
  const printing = 'class PrintingTableBlockEntity { protected boolean exposesItemCapability() { return false; } }';
  const fluidPrinting = 'class PrintingTableBlockEntity { protected boolean exposesItemCapability() { return false; } public <T> LazyOptional<T> getCapability(Capability<T> cap, Direction side) { if (cap == ForgeCapabilities.FLUID_HANDLER) return tank.cast(); return super.getCapability(cap, side); } }';
  const cases = [
    ['the clean source passes', checkUtil(util).length === 0 && checkBlockEntity(be).length === 0 && checkOverrides([{ name: `x/${ALLOWED_OVERRIDE}`, text: printing }]).length === 0],
        ['an entity lookup that is not guarded (an insert aimed at a zombie)', checkUtil(util.replace(/if \(!\(entity instanceof ContainerEntity\)\) continue;[^\n]*/, '')).length > 0],
    ['an entity loop with no lookup', checkUtil(util.replace(/entity\.getCapability\(/g, 'entity.hashCode(')).length > 0],
    ['the guard placed after the lookup', checkUtil(util.replace(/(\s*)(if \(!\(entity instanceof ContainerEntity\)\) continue;)([^\n]*\n)([\s\S]*?)(cap = entity\.getCapability[^\n]*\n)/, '$1$4$5$2$3')).length > 0],
    ['a 1.21 capability name in tryInsert', checkUtil(util.replace('entity.getCapability(', 'entity.getCapability(Capabilities.ItemHandler.ENTITY_AUTOMATION, ').replace('ForgeCapabilities.ITEM_HANDLER, direction).orElse(null);\n                    if (cap != null) break;', 'direction).orElse(null);\n                    if (cap != null) break;')).length > 0],
    ['another ContainerEntity import', checkUtil(util.replace('net.minecraft.world.entity.vehicle.ContainerEntity', 'some.other.ContainerEntity')).length > 0],
    ['the hook declaration missing', checkBlockEntity(be.replace('protected boolean exposesItemCapability()', 'protected boolean somethingElse()')).length > 0],
    ['the default flipped to false', checkBlockEntity(be.replace(/(boolean exposesItemCapability\(\)\s*\{\s*return )true/, '$1false')).length > 0],
    ['getCapability that ignores the hook', checkBlockEntity(be.replace(/ && exposesItemCapability\(\)/, '')).length > 0],
    ['no getCapability', checkBlockEntity(be.replace(/getCapability\(/g, 'getOtherThing(')).length > 0],
    ['an override that returns true in the printing table', checkOverrides([{ name: `x/${ALLOWED_OVERRIDE}`, text: printing.replace('false', 'true') }]).length > 0],
    ['a getCapability that hands out ITEM_HANDLER, outside BCBlockEntity', checkOverrides([{ name: `x/${ALLOWED_OVERRIDE}`, text: fluidPrinting.replace('FLUID_HANDLER', 'ITEM_HANDLER') }]).length > 0],
    ['the legitimate printing table (FLUID_HANDLER, super for the rest, hook returns false) passes', checkOverrides([{ name: `x/${ALLOWED_OVERRIDE}`, text: fluidPrinting }]).length === 0],
    ['an override in another class', checkOverrides([{ name: 'x/ShelfBlockEntity.java', text: printing }]).length > 0],
  ];
  const bad = cases.filter(([, ok]) => !ok);
  if (bad.length) { for (const [n] of bad) console.log(`CONTROL MISSED ${n}`); console.log(`CONTROL FAILED ${bad.length} of ${cases.length}`); process.exit(1); }
  console.log(`CONTROL OK ${cases.length}/${cases.length} cases (planted faults caught, clean sources pass)`);
}

if (process.argv.includes('--control')) control();
else {
  const lines = check();
  if (lines.length) { for (const l of lines) console.log(l); console.log(`CAPABILITIES FAILED ${lines.length} finding(s)`); process.exit(1); }
  console.log('CAPABILITIES OK');
}
