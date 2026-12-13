#!/usr/bin/env node
// 1.21 residue scanner (T3). Fails on any 1.21-only identifier of port/API-DELTA.md left in the given Java files.
//   node tools/port-helper/lint/residue.mjs [path...]       scan the files or directories (default: forge/src); exit 1 on a hit
//   node tools/port-helper/lint/residue.mjs --control        plant every scanned pattern in a temp tree and a clean file; CONTROL OK n/m patterns
//   node tools/port-helper/lint/residue.mjs --upstream 52b2346 --compare port/API-DELTA.md
//                                                            count every pattern on upstream's tree and compare files and matches with the measured rows
// Matching is on the raw text, comments and strings included, like the generator of API-DELTA: a port comment names the AD id, not the 1.21 name.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATTERNS } from './patterns.mjs';
import { displayPath, lineOf, ownedFiles, reportControl, repoRoot, rmDir, targetFiles, tmpDir, upstreamFiles } from './lib.mjs';

const SELF = fileURLToPath(import.meta.url);
const GENERATOR = 'port/tools/measure-delta.mjs';
const scanned = PATTERNS.filter((p) => p.scan);

export function scanText(text) {
  const hits = [];
  for (const p of scanned) for (const m of text.matchAll(p.scanRe ?? p.re)) hits.push({ id: p.id, line: lineOf(text, m.index), text: m[0].trim() });
  return hits.sort((a, b) => a.line - b.line || (a.id < b.id ? -1 : 1));
}

function scan(paths, owns) {
  let files;
  try { files = owns ? ownedFiles(owns) : targetFiles(paths); } catch (e) { console.error(`RESIDUE ERROR: ${e.message}`); return 2; }
  let total = 0, dirty = 0;
  for (const f of files) {
    const hits = scanText(fs.readFileSync(f, 'utf8'));
    if (!hits.length) continue;
    dirty++; total += hits.length;
    for (const h of hits) console.log(`${displayPath(f)}:${h.line}: AD-${h.id} ${h.text}`);
  }
  if (total) { console.error(`RESIDUE FAIL: ${total} matches in ${dirty} of ${files.length} files`); return 1; }
  console.log(`RESIDUE OK ${files.length} files, ${scanned.length} patterns`);
  return 0;
}

// The generator's own regexes, read from its text so the copy in patterns.mjs cannot drift.
function generatorRows() {
  const t = fs.readFileSync(path.join(repoRoot, GENERATOR), 'utf8');
  const a = t.indexOf('const JAVA = ['), b = t.indexOf('\n];', a);
  if (a < 0 || b < 0) throw new Error(`cannot find the JAVA table in ${GENERATOR}`);
  return new Function(`return [${t.slice(a + 'const JAVA = ['.length, b)}]`)();
}

export function measureRows(files) {
  return PATTERNS.map((p) => {
    const hit = [];
    for (const [name, text] of files) { const m = text.match(p.re); if (m && m.length) hit.push([name, m.length]); }
    return { id: p.id, files: hit, occ: hit.reduce((n, [, c]) => n + c, 0) };
  });
}

export function parseDelta(md) {
  const table = new Map(), lists = new Map();
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    let m = /^\| AD-(\w+) \| [^|]* \| .* \| (\d+) \| (\d+) \|$/.exec(line);
    if (m) table.set(m[1], { files: Number(m[2]), occ: Number(m[3]) });
    m = /^- \*\*AD-(\w+)\*\* \((\d+) files\): (.*)$/.exec(line);
    if (m) lists.set(m[1], m[3] === 'none' ? [] : m[3].split(/, (?=[a-z]+:)/).map((s) => { const x = /^(.*) \((\d+)\)$/.exec(s); return x ? [x[1], Number(x[2])] : [s, NaN]; }));
  }
  return { table, lists };
}

export function compareRows(rows, delta) {
  const problems = [];
  const ids = new Set(rows.map((r) => r.id));
  for (const id of [...delta.table.keys(), ...delta.lists.keys()]) if (!ids.has(id)) problems.push(`AD-${id} is in API-DELTA.md but not in the scanner's pattern table`);
  for (const r of rows) {
    const t = delta.table.get(r.id), l = delta.lists.get(r.id);
    if (!t || !l) { problems.push(`AD-${r.id} is missing from API-DELTA.md (${t ? '' : 'table row '}${l ? '' : 'file list'})`); continue; }
    if (t.files !== r.files.length || t.occ !== r.occ) problems.push(`AD-${r.id}: measured ${r.files.length} files / ${r.occ} matches, API-DELTA.md says ${t.files} / ${t.occ}`);
    const a = JSON.stringify(r.files), b = JSON.stringify(l);
    if (a !== b) problems.push(`AD-${r.id}: the per-file list differs from API-DELTA.md`);
  }
  return problems;
}

function compare(sha, deltaPath) {
  const problems = [];
  try {
    const gen = generatorRows();
    if (gen.length !== PATTERNS.length) problems.push(`the generator has ${gen.length} patterns, the scanner ${PATTERNS.length}`);
    for (const [id, , , re] of gen) {
      const p = PATTERNS.find((x) => x.id === id);
      if (!p) problems.push(`AD-${id} is in the generator but not in the scanner`);
      else if (p.re.source !== re.source || p.re.flags !== re.flags) problems.push(`AD-${id}: the regex differs from ${GENERATOR}`);
    }
    const rows = measureRows(upstreamFiles(sha));
    problems.push(...compareRows(rows, parseDelta(fs.readFileSync(path.resolve(deltaPath), 'utf8'))));
    for (const r of rows) {
      const p = PATTERNS.find((x) => x.id === r.id);
      console.log(`AD-${r.id}: ${r.files.length} files, ${r.occ} matches${p.scanRe ? ` (scanned, narrowed regex: ${p.reason})` : p.scan ? ' (scanned)' : ` (not scanned: ${p.reason})`}`);
    }
  } catch (e) { console.error(`RESIDUE ERROR: ${e.message}`); return 2; }
  if (problems.length) { for (const p of problems) console.error(`MISMATCH ${p}`); console.error('RESIDUE COUNTS DIFFER FROM API-DELTA'); return 1; }
  console.log('RESIDUE COUNTS MATCH API-DELTA');
  return 0;
}

// One real upstream line per scanned pattern; rows with no upstream line that the (narrowed) regex matches get a hand-written line.
const SYNTH = {
  S4: '    var s = ItemStack.parse(provider, tag);', S5: '    var t = handler.serializeNBT(provider);', R6: '    void save(RecipeOutput out) {}', E2: '    LevelBasedValue v = null;', G1: '    buf.addVertex(1f, 2f, 3f);',
  G5: '    var rl = ResourceLocation.fromNamespaceAndPath("a", "b");', G6: '    var m = ModelResourceLocation.inventory(rl);', L2: '    DeferredHolder<Block, Block> h = null;', L3: '    var c = level.getCapability(Capabilities.ItemHandler.BLOCK, pos);',
  L6: '    IMenuTypeExtension.create(Menu::new);', L10: '    NeoForge.EVENT_BUS.register(this);', L11: '    SimpleFluidContent c = null;', T4: '    JukeboxSong s = null;', T5: '    stack.hurtAndBreak(1, player, EquipmentSlot.MAINHAND);', T6: '    PotionContents pc = stack.get(DataComponents.POTION_CONTENTS);', J3: '    return switch (o) { case String s -> s; default -> ""; };' };
function plantLine(id, up) {
  const p = PATTERNS.find((x) => x.id === id);
  for (const [, text] of up) for (const line of text.split('\n')) if (line.match(p.scanRe ?? p.re)) return line;
  return SYNTH[id] ?? null;
}

const CLEAN = `package x;
import net.minecraftforge.common.capabilities.ForgeCapabilities;
import net.minecraftforge.registries.DeferredRegister;
import net.minecraft.util.Mth;
import java.util.Comparator;
class Clean {
  void f(Comparator<String> c, ItemStack in, DyeColor d) {
    int a = Mth.clamp(1, 0, 2);
    var cap = stack.getCapability(ForgeCapabilities.ITEM_HANDLER);
    float[] col = d.getTextureDiffuseColors();
    Comparator<String> r = c.reversed();
    var t = in.get(DataComponents.CUSTOM_NAME);
    registry.register(this::g, ModConfigSpecish.X);
    var s2 = ItemStack.of(tag); var h = handler.serializeNBT(); handler.deserializeNBT(tag);
    var rl = ResourceLocation.tryParse("a:b"); var m = new ModelResourceLocation(rl, "inventory");
    stack.hurtAndBreak(1, player, p -> {}); DeferredRegister<Block> reg = DeferredRegister.create(ForgeRegistries.BLOCKS, "x");
    FluidStack fs; IEventBus bus; bus.addListener(this::g); ColoredDeferredHolder<Block> own; @Mod.EventBusSubscriber class Sub {}
    var c2 = level.getCapability(ForgeCapabilities.FLUID_HANDLER, pos); player.openMenu(provider); Particle p0; p0.setColor(1f, 1f, 1f); buf.vertex(1, 2, 3).uv(0, 0);
    void save2(Consumer<FinishedRecipe> out, RecipeBuilder b) {} int e = EnchantmentHelper.getItemEnchantmentLevel(en, st); var j = JukeboxBlockEntity.class;
    // AD-C4 note: a comment that cites the AD id only
  }
}
`;

function run(args) {
  try { return { status: 0, stdout: execFileSync(process.execPath, [SELF, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
  catch (e) { return { status: e.status, stdout: String(e.stdout ?? '') }; }
}

// The scanned set, pinned a second time so that dropping a row from the table in patterns.mjs fails the control (a change needs both places and a review).
const PINNED = 'C4 C7 I2 R1 R5 R6 E2 G1 G2 G5 G6 G9 G10 L1 L2 L3 L4 L5 L6 L7 L8 L9 L10 L11 S4 S5 T1 T2 T4 T5 T6 J2 J3 D1';

function control() {
  const cases = [];
  const root = tmpDir('bc-residue');
  try {
    const up = upstreamFiles('52b2346');
    cases.push(['the scanned pattern ids are exactly the pinned list', [...scanned.map((p) => p.id)].sort().join(' ') === PINNED.split(' ').sort().join(' ')]);
    fs.mkdirSync(path.join(root, 'planted')); fs.mkdirSync(path.join(root, 'nested/deeper'), { recursive: true }); fs.mkdirSync(path.join(root, 'clean'));
    for (const p of scanned) {
      const line = plantLine(p.id, up);
      if (!line) { cases.push([`AD-${p.id}: a line to plant exists`, false]); continue; }
      const f = path.join(root, 'planted', `Plant_${p.id}.java`);
      fs.writeFileSync(f, `class Plant {\n  void g() {\n${line}\n  }\n}\n`);
      const r = run([f]);
      cases.push([`AD-${p.id} planted is flagged (exit 1, id named)`, r.status === 1 && r.stdout.includes(`: AD-${p.id} `)]);
    }
    const cf = path.join(root, 'clean', 'Clean.java');
    fs.writeFileSync(cf, CLEAN);
    const rc = run([cf]);
    cases.push(['a clean 1.20.1 file with near-miss legal forms passes (exit 0, RESIDUE OK)', rc.status === 0 && rc.stdout.includes('RESIDUE OK')]);
    fs.writeFileSync(path.join(root, 'nested/deeper/Deep.java'), 'class Deep { net.neoforged.fml.ModLoadingContext c; }\n');
    const rn = run([path.join(root, 'nested')]);
    cases.push(['a hit in a nested directory is found when the parent directory is given', rn.status === 1 && rn.stdout.includes('AD-L1')]);
    fs.writeFileSync(path.join(root, 'nested/Comment.java'), 'class C { /* uses ItemAbility here */ }\n');
    const rk = run([path.join(root, 'nested/Comment.java')]);
    cases.push(['a 1.21 name inside a comment is flagged (raw text, like the measurement)', rk.status === 1 && rk.stdout.includes('AD-L4')]);
    cases.push(['a missing path is an error (exit 2), not a pass', run([path.join(root, 'does-not-exist')]).status === 2]);
  } catch (e) { cases.push([`control setup: ${String(e.message).split('\n')[0]}`, false]); }
  finally { rmDir(root); }
  return reportControl('patterns', cases);
}

// --plant <file>: a temp copy of the file with one 1.21-only line (a net.neoforged import) added must be flagged.
function plant(file) {
  if (!file || !fs.existsSync(file)) { console.error('RESIDUE ERROR: --plant needs an existing Java file'); return 2; }
  const root = tmpDir('bc-plant');
  try {
    const text = fs.readFileSync(file, 'utf8');
    const before = scanText(text).length;
    const copy = path.join(root, path.basename(file));
    fs.writeFileSync(copy, text.replace(/^(package [^;]*;)/m, '$1\nimport net.neoforged.fml.PlantedResidue;'));
    const after = scanText(fs.readFileSync(copy, 'utf8'));
    if (after.length > before && after.some((h) => h.id === 'L1')) { console.log(`PLANTED CAUGHT ${path.basename(file)}: ${before} -> ${after.length} matches`); return 0; }
    console.error('PLANTED MISSED: the planted 1.21 import was not flagged'); return 1;
  } finally { rmDir(root); }
}

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
if (argv.includes('--control')) process.exit(control());
else if (argv.includes('--compare') || argv.includes('--upstream')) {
  const sha = opt('--upstream'), d = opt('--compare');
  if (!sha || !d) { console.error('usage: residue.mjs --upstream <sha> --compare <API-DELTA.md>'); process.exit(2); }
  process.exit(compare(sha, d));
} else if (argv.includes('--plant')) process.exit(plant(opt('--plant')));
else if (argv.includes('--owns-from')) process.exit(scan([], opt('--owns-from')));
else process.exit(scan(argv.filter((a) => a !== '--all')));
