#!/usr/bin/env node
// Silent-override lint (T3). Fails on any method declaration with a 1.21 signature (rows AD-S2, AD-S3, AD-I1, AD-C5, AD-O1 to AD-O6, AD-T2 of
// port/API-DELTA.md, plus AD-G3, AD-G4 and AD-G8 by coordinator ruling R5-1: signatures.mjs) that 1.20.1 would compile as a new,
// never-called method. Calls are never flagged; 1.20.1-signature declarations are never flagged, with or without @Override.
//   node tools/port-helper/lint/silent-override.mjs [path...]   default: forge/src; exit 1 on a hit, 2 on a usage error
//   node tools/port-helper/lint/silent-override.mjs --owns-from <GATES.md>   scan the Java files of the ledger's OWNS: line (exit 2 if it matches none)
//   node tools/port-helper/lint/silent-override.mjs --plant <file>   a temp copy with an un-annotated loadAdditional(CompoundTag, HolderLookup.Provider) added must be flagged
//   node tools/port-helper/lint/silent-override.mjs --control    planted faults in a temp tree; CONTROL OK n/m signatures
//   node tools/port-helper/lint/silent-override.mjs --upstream 52b2346   list the declarations the lint flags in upstream's own tree (a sanity count)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDeclarations } from './java-decls.mjs';
import { ACCEPTED, check, RULES } from './signatures.mjs';
import { displayPath, lineOf, ownedFiles, parseArgs, reportControl, rmDir, targetFiles, tmpDir, upstreamFiles } from './lib.mjs';

const SELF = fileURLToPath(import.meta.url);

function lintText(text, file = '') {
  const hits = [];
  const norm = file.split(path.sep).join('/');
  for (const d of findDeclarations(text)) for (const c of check(d)) {
    if (ACCEPTED.some((a) => a.id === c.id && a.name === d.name && a.params === d.params.join(',') && (norm === a.file || norm.endsWith('/' + a.file)))) continue;
    hits.push({ id: c.id, line: lineOf(text, d.index), sig: `${d.ret} ${d.name}(${d.params.join(', ')})`, note: c.note });
  }
  return hits;
}

function scan(paths, owns) {
  let files;
  try { files = owns ? ownedFiles(owns) : targetFiles(paths); } catch (e) { console.error(`SILENT-OVERRIDE ERROR: ${e.message}`); return 2; }
  if (!files.length) { console.error('SILENT-OVERRIDE ERROR: no Java file to scan (an empty folder or a glob that matches nothing must not pass)'); return 2; }
  let total = 0, dirty = 0;
  for (const f of files) {
    const hits = lintText(fs.readFileSync(f, 'utf8'), f);
    if (!hits.length) continue;
    dirty++; total += hits.length;
    for (const h of hits) console.log(`${displayPath(f)}:${h.line}: ${h.id} ${h.sig}: ${h.note}`);
  }
  if (total) { console.error(`SILENT-OVERRIDE FAIL: ${total} declarations in ${dirty} of ${files.length} files`); return 1; }
  console.log(`SILENT-OVERRIDE OK ${files.length} files, ${RULES.length} signatures`);
  return 0;
}

// --plant <file>: a temp copy of the file with an un-annotated loadAdditional(CompoundTag, HolderLookup.Provider) added before its last closing brace must be flagged.
function plant(file) {
  if (!file || !fs.existsSync(file)) { console.error('SILENT-OVERRIDE ERROR: --plant needs an existing Java file'); return 2; }
  const text = fs.readFileSync(file, 'utf8');
  const cut = text.lastIndexOf('}');
  if (cut < 0) { console.error('SILENT-OVERRIDE ERROR: the file has no closing brace'); return 2; }
  const planted = `${text.slice(0, cut)}\n  void loadAdditional(net.minecraft.nbt.CompoundTag plantedTag, net.minecraft.core.HolderLookup.Provider plantedProvider) {}\n${text.slice(cut)}`;
  const before = lintText(text, file).length, after = lintText(planted, file);
  if (after.length > before && after.some((h) => h.id === 'AD-S2' && h.sig.includes('loadAdditional(CompoundTag, Provider)'))) { console.log(`PLANTED CAUGHT ${path.basename(file)}: ${before} -> ${after.length} declarations`); return 0; }
  console.error('PLANTED MISSED: the planted 1.21 method was not flagged'); return 1;
}

function upstream(sha) {
  const per = {};
  try {
    for (const [name, text] of upstreamFiles(sha)) for (const h of lintText(text, name)) { (per[h.id] ??= new Map()).set(name, (per[h.id].get(name) ?? 0) + 1); }
  } catch (e) { console.error(`SILENT-OVERRIDE ERROR: ${e.message}`); return 2; }
  for (const id of Object.keys(per).sort()) console.log(`${id}: ${per[id].size} files, ${[...per[id].values()].reduce((a, b) => a + b, 0)} declarations`);
  return 0;
}

// Planted faults. `bad` sources are written WITHOUT @Override and must be flagged with the named id; `good` sources (1.20.1 signatures, with @Override) must not be.
const w = (body) => `package x;\nimport net.minecraft.core.HolderLookup;\nclass C {\n${body}\n}\n`;
const BAD = [
  ['AD-S2', 'saveAdditional with the 1.21 provider parameter', 'protected void saveAdditional(CompoundTag t, HolderLookup.Provider p) {}'],
  ['AD-S2', 'saveAdditional, parameters on separate lines with @Nullable and final', 'protected void saveAdditional(\n    @Nullable final CompoundTag t, // the tag\n    final net.minecraft.core.HolderLookup.Provider p\n) {}'],
  ['AD-S2', 'loadAdditional with the provider', 'protected void loadAdditional(CompoundTag t, HolderLookup.Provider p) {}'],
  ['AD-S2', 'loadAdditional without the provider (dropped @Override, drops save data silently)', 'protected void loadAdditional(CompoundTag t) {}'],
  ['AD-S3', 'getUpdateTag with the provider', 'public CompoundTag getUpdateTag(HolderLookup.Provider p) { return null; }'],
  ['AD-S3', 'handleUpdateTag with the provider', 'public void handleUpdateTag(CompoundTag t, Provider p) {}'],
  ['AD-S3', 'onDataPacket with the provider', 'public void onDataPacket(Connection c, ClientboundBlockEntityDataPacket k, HolderLookup.Provider p) {}'],
  ['AD-I1', 'useItemOn', 'protected ItemInteractionResult useItemOn(ItemStack s, BlockState st, Level l, BlockPos p, Player pl, InteractionHand h, BlockHitResult r) { return null; }'],
  ['AD-I1', 'useWithoutItem', 'protected InteractionResult useWithoutItem(BlockState st, Level l, BlockPos p, Player pl, BlockHitResult r) { return null; }'],
  ['AD-C5', 'applyImplicitComponents with the 1.21 input type', 'protected void applyImplicitComponents(DataComponentInput in) {}'],
  ['AD-C5', 'collectImplicitComponents with the 1.21 builder', 'protected void collectImplicitComponents(DataComponentMap.Builder b) {}'],
  ['AD-C5', 'removeComponentsFromTag', 'public void removeComponentsFromTag(CompoundTag t) {}'],
  ['AD-O1', 'getCloneItemStack with LevelReader', 'public ItemStack getCloneItemStack(LevelReader l, BlockPos p, BlockState s) { return null; }'],
  ['AD-O2', 'playerWillDestroy returning BlockState', 'public BlockState playerWillDestroy(Level l, BlockPos p, BlockState s, Player pl) { return s; }'],
  ['AD-O3', 'appendHoverText with Item.TooltipContext', 'public void appendHoverText(ItemStack s, Item.TooltipContext c, List<Component> t, TooltipFlag f) {}'],
  ['AD-O4', 'getToolModifiedState with ItemAbility', 'public BlockState getToolModifiedState(BlockState s, UseOnContext c, ItemAbility a, boolean sim) { return null; }'],
  ['AD-O5', 'defineSynchedData with the builder', 'protected void defineSynchedData(SynchedEntityData.Builder b) {}'],
  ['AD-O6', 'assemble with a provider', 'public ItemStack assemble(CraftingInput in, HolderLookup.Provider p) { return null; }'],
  ['AD-O6', 'getResultItem with a provider', 'public ItemStack getResultItem(HolderLookup.Provider p) { return null; }'],
  ['AD-T2', 'any method with a TooltipContext parameter (not a listed name)', 'public void tip(Item.TooltipContext ctx) {}'],
  ['AD-S2', 'a declaration inside an anonymous class', 'void f() { Object o = new BlockEntity() { protected void saveAdditional(CompoundTag t, HolderLookup.Provider p) {} }; }'],
  ['AD-S2', 'an abstract declaration of an interface (ends with a semicolon)', 'void saveAdditional(CompoundTag t, HolderLookup.Provider p);'],
  ['AD-S2', 'a generic method with a throws clause', 'public <T extends Foo> void saveAdditional(Map<String, List<T>> m, HolderLookup.Provider p) throws IOException {}'],
  ['R5-10', 'getRemainingItems with CraftingInput (upstream BigBookCloningRecipe)', '@Override public NonNullList<ItemStack> getRemainingItems(CraftingInput in) { return null; }'],
  ['R5-10', 'getRemainingItems with RecipeInput', 'public NonNullList<ItemStack> getRemainingItems(RecipeInput in) { return null; }'],
  ['AD-O3', 'appendHoverText with a fifth parameter (allow-list, not a deny-list)', 'public void appendHoverText(ItemStack s, Level l, List<Component> t, TooltipFlag f, int extra) {}'],
  ['AD-O1', 'getCloneItemStack with an unexpected first type', 'public ItemStack getCloneItemStack(LevelAccessor l, BlockPos p, BlockState s) { return null; }'],
  ['AD-O6', 'assemble with a RegistryAccess-less provider-only signature', 'public ItemStack assemble(Container c, HolderLookup.Provider p) { return null; }'],
  ['AD-O6', 'assemble with RecipeInput', 'public ItemStack assemble(RecipeInput in, RegistryAccess r) { return null; }'],
  ['AD-S3', 'handleUpdateTag with an unexpected extra parameter', 'public void handleUpdateTag(CompoundTag t, int x) {}'],
  ['AD-S2', 'saveAdditional with an unexpected second type', 'protected void saveAdditional(CompoundTag t, int x) {}'],
  ['AD-G3', 'renderBackground with the 1.21 mouse and tick parameters', 'public void renderBackground(GuiGraphics g, int x, int y, float t) {}'],
  ['AD-G4', 'mouseScrolled with the 1.21 horizontal scroll', 'public boolean mouseScrolled(double a, double b, double c, double d) { return false; }'],
  ['AD-G8', 'getRenderBoundingBox on the renderer', 'public AABB getRenderBoundingBox(FancyArmorStandBlockEntity be) { return null; }'],
];
const GOOD = [
  ['saveAdditional(CompoundTag)', '@Override protected void saveAdditional(CompoundTag t) {}'],
  ['load(CompoundTag)', '@Override public void load(CompoundTag t) {}'],
  ['getUpdateTag()', '@Override public CompoundTag getUpdateTag() { return null; }'],
  ['handleUpdateTag(CompoundTag)', '@Override public void handleUpdateTag(CompoundTag t) {}'],
  ['onDataPacket(Connection, ClientboundBlockEntityDataPacket)', '@Override public void onDataPacket(Connection c, ClientboundBlockEntityDataPacket k) {}'],
  ['use(...) (1.20.1 interaction)', '@Override public InteractionResult use(BlockState s, Level l, BlockPos p, Player pl, InteractionHand h, BlockHitResult r) { return null; }'],
  ['applyImplicitComponents(ComponentReader) (Seam Kit)', '@Override protected void applyImplicitComponents(ComponentReader in) {}'],
  ['collectImplicitComponents(ComponentWriter) (Seam Kit)', '@Override protected void collectImplicitComponents(ComponentWriter out) {}'],
  ['getCloneItemStack(BlockGetter, BlockPos, BlockState)', '@Override public ItemStack getCloneItemStack(BlockGetter l, BlockPos p, BlockState s) { return null; }'],
  ['getCloneItemStack, Forge 5-argument form', '@Override public ItemStack getCloneItemStack(BlockState s, HitResult h, BlockGetter l, BlockPos p, Player pl) { return null; }'],
  ['playerWillDestroy returning void', '@Override public void playerWillDestroy(Level l, BlockPos p, BlockState s, Player pl) {}'],
  ['appendHoverText(ItemStack, Level, List, TooltipFlag)', '@Override public void appendHoverText(ItemStack s, @Nullable Level l, List<Component> t, TooltipFlag f) {}'],
  ['appendHoverText(ItemStack, BlockGetter, List, TooltipFlag)', '@Override public void appendHoverText(ItemStack s, @Nullable BlockGetter l, List<Component> t, TooltipFlag f) {}'],
  ['getToolModifiedState with ToolAction', '@Override public BlockState getToolModifiedState(BlockState s, UseOnContext c, ToolAction a, boolean sim) { return null; }'],
  ['defineSynchedData()', '@Override protected void defineSynchedData() {}'],
  ['assemble(Container, RegistryAccess)', '@Override public ItemStack assemble(Container c, RegistryAccess r) { return null; }'],
  ['getResultItem(RegistryAccess)', '@Override public ItemStack getResultItem(RegistryAccess r) { return null; }'],
  ['renderBackground(GuiGraphics)', '@Override public void renderBackground(GuiGraphics g) {}'],
  ['mouseScrolled(double, double, double)', '@Override public boolean mouseScrolled(double a, double b, double c) { return false; }'],
  ['getRemainingItems(CraftingContainer) (1.20.1 twin)', '@Override public NonNullList<ItemStack> getRemainingItems(CraftingContainer c) { return null; }'],
  ['getRemainingItems with the mod\'s own input type (not flagged: javac covers a wrong type)', '@Override public NonNullList<ItemStack> getRemainingItems(PrintingTableRecipeInput in) { return null; }'],
  ['getRenderBoundingBox()', '@Override public AABB getRenderBoundingBox() { return null; }'],
  ['calls and look-alikes are not declarations', 'void f() { be.saveAdditional(t, p); x = useItemOn(a); return loadAdditional(t); }\n  void g() { run(() -> loadAdditional(t)); if (a > loadAdditional(t)) {} this.<T>getUpdateTag(p); new Thread(useItemOn(1)); }'],
  ['text in comments and strings is not a declaration', '// void saveAdditional(CompoundTag t, HolderLookup.Provider p) {}\n  /* void useItemOn(int a) {} */ String s = "void loadAdditional(int a) {}"; char c = \'(\';'],
];

function control() {
  const cases = [];
  const root = tmpDir('bc-override');
  try {
    const bad = path.join(root, 'bad'), good = path.join(root, 'good');
    fs.mkdirSync(bad); fs.mkdirSync(good);
    BAD.forEach(([, , body], i) => fs.writeFileSync(path.join(bad, `Bad${i}.java`), w(body)));
    GOOD.forEach(([, body], i) => fs.writeFileSync(path.join(good, `Good${i}.java`), w(body)));
    const run = (dir) => { try { return { status: 0, stdout: execFileSync(process.execPath, [SELF, dir], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { status: e.status, stdout: String(e.stdout ?? '') }; } };
    const rb = run(bad), rg = run(good);
    const flagged = (name, id) => rb.stdout.split('\n').some((l) => l.includes(`${name}:`) && l.includes(`: ${id} `));
    BAD.forEach(([id, what], i) => cases.push([`${id} flagged: ${what}`, flagged(`Bad${i}.java`, id)]));
    GOOD.forEach(([what], i) => cases.push([`not flagged: ${what}`, !rg.stdout.includes(`Good${i}.java`)]));
    cases.push(['the run over the faults exits 1, the run over the 1.20.1 twins exits 0', rb.status === 1 && rg.status === 0]);
    cases.push(['a missing path is an error (exit 2)', run(path.join(root, 'nope')).status === 2]);
    // the accepted-by-design list: the exact method in the exact file passes, the same name elsewhere or with the provider is flagged
    const acc = path.join(root, 'acc/content/printingtable');
    fs.mkdirSync(acc, { recursive: true }); fs.mkdirSync(path.join(root, 'acc/other'), { recursive: true });
    fs.writeFileSync(path.join(acc, 'PrintingTableTank.java'), w('public void loadAdditional(CompoundTag t) {}'));
    fs.writeFileSync(path.join(root, 'acc/other/Tank.java'), w('public void loadAdditional(CompoundTag t) {}'));
    const acc2 = path.join(root, 'acc2/content/printingtable');
    fs.mkdirSync(acc2, { recursive: true });
    fs.writeFileSync(path.join(acc2, 'PrintingTableTank.java'), w('public void loadAdditional(CompoundTag t, HolderLookup.Provider p) {}'));
    const ra = run(path.join(root, 'acc'));
    cases.push(['accepted by design: loadAdditional(CompoundTag) in PrintingTableTank.java is not flagged', !ra.stdout.includes('PrintingTableTank.java')]);
    cases.push(['accepted by design is exact: the same method in another file is flagged', /(^|\n)Tank\.java:/.test(ra.stdout)]);
    cases.push(['accepted by design is exact: the provider form in PrintingTableTank.java is still flagged', run(path.join(root, 'acc2')).stdout.includes('PrintingTableTank.java:')]);
    // --owns-from over a small tree under --root, and --plant
    const tree = path.join(root, 'tree');
    fs.mkdirSync(path.join(tree, 'forge/src/main/java/x/own'), { recursive: true }); fs.mkdirSync(path.join(tree, 'forge/src/main/java/x/other'), { recursive: true });
    fs.writeFileSync(path.join(tree, 'forge/src/main/java/x/own/A.java'), w('protected void loadAdditional(CompoundTag t, HolderLookup.Provider p) {}'));
    fs.writeFileSync(path.join(tree, 'forge/src/main/java/x/other/B.java'), w('@Override protected void saveAdditional(CompoundTag t) {}'));
    const led = (own) => { const f = path.join(root, `L${Math.random().toString(36).slice(2)}.md`); fs.writeFileSync(f, `# Gates\n\nOWNS: ${own}, port/notes/**\n`); return f; };
    const runA = (args) => { try { return { status: 0, stdout: execFileSync(process.execPath, [SELF, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { status: e.status, stdout: String(e.stdout ?? '') }; } };
    const ro = runA(['--root', tree, '--owns-from', led('forge/src/main/java/x/own/**')]);
    cases.push(['--owns-from scans exactly the owned files (the hit in own/ is found, exit 1)', ro.status === 1 && ro.stdout.includes('own/A.java') && !ro.stdout.includes('other/B.java')]);
    const rclean = runA(['--root', tree, '--owns-from', led('forge/src/main/java/x/other/**')]);
    cases.push(['--owns-from over a clean owned folder passes (exit 0, SILENT-OVERRIDE OK 1 files)', rclean.status === 0 && rclean.stdout.includes('SILENT-OVERRIDE OK 1 files')]);
    cases.push(['--owns-from whose globs match no Java file is an error (exit 2)', runA(['--root', tree, '--owns-from', led('forge/src/main/java/nowhere/**')]).status === 2]);
    const rp = runA(['--plant', path.join(tree, 'forge/src/main/java/x/other/B.java')]);
    cases.push(['--plant: an un-annotated loadAdditional(CompoundTag, HolderLookup.Provider) planted in a copy is caught (PLANTED CAUGHT)', rp.status === 0 && rp.stdout.includes('PLANTED CAUGHT')]);
    fs.writeFileSync(path.join(root, 'Open.java'), 'class A { /* }');
    const rm = runA(['--plant', path.join(root, 'Open.java')]);
    cases.push(['--plant reports PLANTED MISSED (exit 1) when the planted method is not seen (planted inside an open comment)', rm.status === 1]);
    cases.push(['an unknown option (a typo such as --owns-form) is an error (exit 2), never a pass', runA(['--root', tree, '--owns-form', 'x']).status === 2]);
    fs.mkdirSync(path.join(root, 'nojava'));
    cases.push(['an explicit folder with no Java file is an error (exit 2), never SILENT-OVERRIDE OK 0 files', runA([path.join(root, 'nojava')]).status === 2]);
    cases.push(['the accepted entry needs a path boundary: XPrintingTableTank.java is still flagged', (() => { const d = path.join(root, 'acc3/content/printingtable'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'XPrintingTableTank.java'), w('public void loadAdditional(CompoundTag t) {}')); return runA([path.join(root, 'acc3')]).stdout.includes('XPrintingTableTank.java:'); })()]);
    cases.push(['a valueless typo option (--controll) is an error (exit 2), never ignored', runA(['--root', tree, '--controll']).status === 2]);
    cases.push(['--plant on a missing file is an error (exit 2)', runA(['--plant', path.join(tree, 'none.java')]).status === 2]);
    const covered = new Set(BAD.map((b) => b[0]));
    cases.push(['every rule id of the signature table has a planted fault', RULES.every((r) => covered.has(r.id))]);
  } catch (e) { cases.push([`control setup: ${String(e.message).split('\n')[0]}`, false]); }
  finally { rmDir(root); }
  return reportControl('signatures', cases);
}

const argv = process.argv.slice(2);
let cli;
try { cli = parseArgs(argv); } catch (e) { console.error(`SILENT-OVERRIDE ERROR: ${e.message}`); process.exit(2); }
const f = cli.flags;
if (f['--control']) process.exit(control());
else if (f['--upstream']) process.exit(upstream(f['--upstream']));
else if (f['--plant']) process.exit(plant(f['--plant']));
else if (f['--owns-from']) process.exit(scan([], f['--owns-from']));
else process.exit(scan(cli.paths));
