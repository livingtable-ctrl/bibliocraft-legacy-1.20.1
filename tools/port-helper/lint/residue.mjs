#!/usr/bin/env node
// 1.21 residue scanner (T3). Fails on any 1.21-only identifier of port/API-DELTA.md left in the given Java files.
//   node tools/port-helper/lint/residue.mjs [path...]       scan the files or directories (default: forge/src); exit 1 on a hit
//   node tools/port-helper/lint/residue.mjs --owns-from <GATES.md>   scan the Java files of the ledger's OWNS: line (exit 2 if it matches none)
//   node tools/port-helper/lint/residue.mjs --plant <file>   a temp copy with a net.neoforged import added must be flagged (PLANTED CAUGHT)
//   node tools/port-helper/lint/residue.mjs --all            the same as the default: every Java file of forge/src
//   Unknown options and an empty scan are errors (exit 2).
//   node tools/port-helper/lint/residue.mjs --control        plant every scanned pattern in a temp tree and a clean file; CONTROL OK n/m patterns
//   node tools/port-helper/lint/residue.mjs --upstream 52b2346 --compare port/API-DELTA.md
//                                                            count every pattern on upstream's tree and compare files and matches with the measured rows
// Matching is on the raw text, comments and strings included, like the generator of API-DELTA: a port comment names the AD id, not the 1.21 name.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATTERNS } from './patterns.mjs';
import { callArgs } from './java-decls.mjs';
import { displayPath, lineOf, ownedFiles, parseArgs, reportControl, repoRoot, rmDir, targetFiles, tmpDir, upstreamFiles } from './lib.mjs';

const SELF = fileURLToPath(import.meta.url);
const GENERATOR = 'port/tools/measure-delta.mjs';
const scanned = PATTERNS.filter((p) => p.scan);

// Rows that need the arguments of a call (balanced brackets) instead of a regex: each returns [{ index, text }].
const FN = {
  S5: (text) => [
    ...callArgs(text, 'serializeNBT').filter((c) => c.args.length >= 1 && c.args[0] !== '').map((c) => ({ index: c.index, text: 'serializeNBT(' + c.args.join(', ') + ')' })),
    ...callArgs(text, 'deserializeNBT').filter((c) => c.args.length >= 2).map((c) => ({ index: c.index, text: 'deserializeNBT(' + c.args.join(', ') + ')' })),
  ],
  L6: (text) => callArgs(text, 'openMenu').filter((c) => c.args.length >= 2).map((c) => ({ index: c.index, text: 'openMenu(' + c.args.join(', ') + ')' })),
  T5: (text) => callArgs(text, 'hurtAndBreak').filter((c) => c.args.length >= 3 && /EquipmentSlot|getSlotForHand/.test(c.args[2]) && !/->|::/.test(c.args[2])).map((c) => ({ index: c.index, text: 'hurtAndBreak(' + c.args.join(', ') + ')' })),
};

export function scanText(text) {
  const hits = [];
  for (const p of scanned) {
    if (p.scanRe || !p.fn) for (const m of text.matchAll(p.scanRe ?? p.re)) hits.push({ id: p.id, line: lineOf(text, m.index), text: m[0].trim() });
    if (p.fn) for (const h of FN[p.id](text)) hits.push({ id: p.id, line: lineOf(text, h.index), text: h.text.replace(/\s+/g, ' ').slice(0, 100) });
  }
  return hits.sort((a, b) => a.line - b.line || (a.id < b.id ? -1 : 1));
}

function scan(paths, owns) {
  let files;
  try { files = owns ? ownedFiles(owns) : targetFiles(paths); } catch (e) { console.error(`RESIDUE ERROR: ${e.message}`); return 2; }
  if (!files.length) { console.error('RESIDUE ERROR: no Java file to scan (an empty folder or a glob that matches nothing must not pass)'); return 2; }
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
      console.log(`AD-${r.id}: ${r.files.length} files, ${r.occ} matches${p.scanRe || p.fn ? ` (scanned, narrowed: ${p.reason})` : p.scan ? ' (scanned)' : ` (not scanned: ${p.reason})`}`);
    }
  } catch (e) { console.error(`RESIDUE ERROR: ${e.message}`); return 2; }
  if (problems.length) { for (const p of problems) console.error(`MISMATCH ${p}`); console.error('RESIDUE COUNTS DIFFER FROM API-DELTA'); return 1; }
  console.log('RESIDUE COUNTS MATCH API-DELTA');
  return 0;
}

// Planted 1.21 lines, ONE PER ALTERNATIVE of every scanned regex (a deleted alternative then fails the control), each must be flagged with its own row id.
const SAMPLES = {
  C3: ['import net.minecraft.core.component.DataComponents;'],
  C4: ['Item.Properties p = new Item.Properties().component(X, 1);'],
  C6: ['import net.minecraft.world.item.component.DyedItemColor;', 'import net.minecraft.world.item.component.ItemContainerContents;', 'import net.minecraft.world.item.component.WritableBookContent;', 'import net.minecraft.world.item.component.WrittenBookContent;', 'import net.minecraft.world.item.enchantment.ItemEnchantments;', 'import net.minecraft.world.item.component.CustomData;', 'import net.minecraft.server.network.Filterable;', 'import net.minecraft.world.item.component.*;'],
  C7: ['DataComponentMap m;', 'DataComponentPatch p;', 'stack.applyComponents(m);'],
  N1: ['import net.minecraft.network.codec.StreamCodec;', 'import net.minecraft.network.codec.*;'],
  N2: ['import net.minecraft.network.codec.ByteBufCodecs;'],
  N3: ['import net.minecraft.network.protocol.common.custom.CustomPacketPayload;'],
  N4: ['var a = ItemStack.STREAM_CODEC;', 'var a = BlockPos.STREAM_CODEC;', 'var a = GlobalPos.STREAM_CODEC;', 'var a = ComponentSerialization.STREAM_CODEC;', 'var a = ResourceLocation.STREAM_CODEC;', 'var a = UUIDUtil.STREAM_CODEC;', 'var a = Ingredient.CONTENTS_STREAM_CODEC;', 'var a = FluidStack.OPTIONAL_STREAM_CODEC;', 'var a = Style.Serializer.STREAM_CODEC;', 'var a = ResourceKey.STREAM_CODEC;'],
  N6: ['import net.minecraft.network.RegistryFriendlyByteBuf;'],
  S4: ['var s = ItemStack.parse(p, t);', 'var s = ItemStack.parseOptional(p, t);'],
  S5: ['var t = h.serializeNBT(provider);', 'h.deserializeNBT(provider, tag);', 'h.deserializeNBT(level.registryAccess(), tag);', 'h.deserializeNBT(a.b(c(d)), tag);', 'var t = h.serializeNBT(level.registryAccess());'],
  I2: ['ItemInteractionResult r = null;'],
  R1: ['RecipeInput in;', 'CraftingInput in;'],
  R2: ['RecipeHolder<Recipe<?>> h;', 'list.map(RecipeHolder::value);', 'import net.minecraft.world.item.crafting.RecipeHolder;'],
  R5: ['var c = Ingredient.CODEC;', 'var c = Ingredient.CODEC_NONEMPTY;', 'var c = ItemStack.OPTIONAL_CODEC;', 'var c = ItemStack.STRICT_CODEC;', 'var c = ItemStack.SINGLE_ITEM_CODEC;'],
  R6: ['void save(RecipeOutput out) {}', 'ShapedRecipePattern p;'],
  E2: ['LevelBasedValue v = null;'],
  G1: ['b.addVertex(1f, 2f, 3f);', 'b.setUv(0f, 0f);', 'b.setUv1(0, 0);', 'b.setUv2(0, 0);', 'b.setNormal(0f, 1f, 0f);'],
  G2: ['g.blitSprite(rl, 0, 0, 1, 1);'],
  G5: ['var r = ResourceLocation.fromNamespaceAndPath("a", "b");', 'var r = ResourceLocation.parse("a:b");', 'var r = ResourceLocation.withDefaultNamespace("b");'],
  G6: ['var m = ModelResourceLocation.inventory(rl);', 'var m = ModelResourceLocation.standalone(rl);'],
  G9: ['DeltaTracker d;', 'var t = mc.getGameTimeDeltaPartialTick(true);', 'var t = mc.getTimer();'],
  G10: ['var c = dye.getTextureDiffuseColor();'],
  L1: ['import net.neoforged.fml.ModLoadingContext;'],
  L2: ['DeferredHolder<Block, Block> h;', 'DeferredBlock<Block> h;', 'DeferredItem<Item> h;', 'DeferredRegister.Blocks b;', 'DeferredRegister.Items i;', 'DeferredRegister.DataComponents d;', 'var r = DeferredRegister.createBlocks("x");', 'var r = DeferredRegister.createItems("x");', 'var r = DeferredRegister.createDataComponents("x");'],
  L3: ['BlockCapability<X, Y> c;', 'ItemCapability<X, Y> c;', 'var h = s.getItemCapability(c);', 'var h = s.getFluidCapability(c);', 'var h = level.getCapability(Capabilities.ItemHandler.BLOCK, pos);', 'var h = Capabilities.FluidHandler.ITEM;', 'var h = Capabilities.EnergyStorage.BLOCK;'],
  L4: ['ItemAbility a;', 'var a = ItemAbilities.AXE_STRIP;'],
  L5: ['ModConfigSpec s;', 'IConfigScreenFactory f;', 'ConfigurationScreen c;'],
  L6: ['IMenuTypeExtension.create(Menu::new);', 'player.openMenu(provider, buf -> buf.writeInt(1));', 'player.openMenu(new SimpleMenuProvider(a, b), (buf) -> {});', 'sp.openMenu(new SimpleMenuProvider((id, inv, p) -> new Menu(id, inv, h), getDescription()), buf -> buf.writeEnum(h));'],
  L7: ['import net.minecraft.testframework.Foo;'],
  L8: ['var p = Properties.ofFullCopy(b);', 'var p = Properties.ofLegacyCopy(b);'],
  L9: ['public MapCodec<X> codec() { return C; }', 'var c = simpleCodec(X::new);'],
  L10: ['NeoForge.EVENT_BUS.register(this);'],
  L11: ['SimpleFluidContent c = null;'],
  L12: ['var t = Tags.Fluids.EXPERIENCE;', 'var t = Tags.Items.GLASS_BLOCKS;', 'var t = Tags.Items.GLASS_BLOCKS_COLORLESS;', 'var t = Tags.Items.LEATHERS;', 'var t = Tags.Items.MUSIC_DISCS;', 'var t = Tags.Items.PLAYER_WORKSTATIONS_CRAFTING_TABLES;', 'var t = Tags.Items.STRINGS;'],
  T1: ['SynchedEntityData.Builder b;', 'var v = getPassengerAttachmentPoint(e, d, s);', 'var v = getPassengerRidingPosition(e);', 'var v = getVehicleAttachmentPoint(e);', 'var g = getDefaultGravity();', 'EntityAttachment a;'],
  T2: ['void tip(Item.TooltipContext c) {}'],
  T4: ['JukeboxSong s;', 'JukeboxPlayable p;'],
  T5: ['var b = ItemStack.isSameItemSameComponents(a, c);', 'var b = stack.transmuteCopy(item, 1);', 'stack.hurtAndBreak(1, player, EquipmentSlot.MAINHAND);', 'stack.hurtAndBreak(stack.getCount(), player, LivingEntity.getSlotForHand(hand));', 'stack.hurtAndBreak(1, getPlayer(x), EquipmentSlot.MAINHAND);', 'stack.hurtAndBreak(1, player, hand == InteractionHand.MAIN_HAND ? EquipmentSlot.MAINHAND : EquipmentSlot.OFFHAND);'],
  T6: ['PotionContents pc;'],
  J2: ['var v = Math.clamp(a, 0, 1);'],
  J3: ['return switch (o) { case String s -> s; default -> ""; };', 'return switch (o) { case null -> 0; default -> 1; };', 'switch (o) { case String s: break; }', 'if (o instanceof Point(var x, var y)) {}'],
  D1: ['var v = r.getOrThrow();', 'var c = Codec.string(1, 2);', 'var c = Codec.sizeLimitedListOf(3);', 'var c = codec.listOf(3);'],
};

// Legal 1.20.1 / Forge 47 / Seam Kit near-misses of the narrowed rows: none of them may be flagged.
const CLEAN = `package x;
import net.minecraftforge.common.capabilities.ForgeCapabilities;
import net.minecraftforge.registries.DeferredRegister;
import net.minecraftforge.fml.common.Mod.EventBusSubscriber;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import net.minecraft.util.Mth;
import java.util.Comparator;
@EventBusSubscriber(modid = "x")
class Clean implements RecipeHolder {
  void f(Comparator<String> c, ItemStack in, DyeColor d) {
    int a = Mth.clamp(1, 0, 2);
    var cap = stack.getCapability(ForgeCapabilities.ITEM_HANDLER);
    float[] col = d.getTextureDiffuseColors();
    Comparator<String> r = c.reversed();
    var t = in.get(DataComponents.CUSTOM_NAME);
    registry.register(this::g, ModConfigSpecish.X);
    var s2 = ItemStack.of(tag); var h = handler.serializeNBT(); handler.deserializeNBT(tag); handler.deserializeNBT(level.getTag());
    var rl = ResourceLocation.tryParse("a:b"); var m = new ModelResourceLocation(rl, "inventory"); var v = ModelResourceLocation.vanilla("a", "b");
    stack.hurtAndBreak(1, player, p -> p.broadcastBreakEvent(EquipmentSlot.MAINHAND)); stack.hurtAndBreak(amount, e, p -> {});
    DeferredRegister<Block> reg = DeferredRegister.create(ForgeRegistries.BLOCKS, "x"); ColoredDeferredHolder<Block> own;
    FluidStack fs; IEventBus bus; bus.addListener(this::g); var ds = DataComponentType.STREAM_CODEC;
    var c2 = level.getCapability(ForgeCapabilities.FLUID_HANDLER, pos); player.openMenu(provider); player.openMenu(new SimpleMenuProvider(a, b));
    Particle p0; p0.setColor(1f, 1f, 1f); Minecraft.getInstance().setOverlay(o); buf.vertex(1, 2, 3).uv(0, 0);
    void save2(Consumer<FinishedRecipe> out, RecipeBuilder b) {} int e = EnchantmentHelper.getItemEnchantmentLevel(en, st); var j = JukeboxBlockEntity.class;
    event.getComponents().add(x); stack.hurtAndBreak(1, p, pl -> pl.broadcastBreakEvent(hand == InteractionHand.MAIN_HAND ? EquipmentSlot.MAINHAND : EquipmentSlot.OFFHAND));
    var tg = Tags.Items.INGOTS_IRON; var rd = Tags.Items.RODS_WOODEN; var own2 = BCTags.Items.STRINGS; var fl = Tags.Fluids.MILK;
    // AD-C4 note: a comment that cites the AD id only
  }
}
`;

// The public methods of EnchantmentHelper in the 1.20.1 jar (javap): a call to any of them is legal and must not be flagged by row E2.
const EH_LEGAL = 'deserializeEnchantments doPostDamageEffects doPostHurtEffects enchantItem filterCompatibleEnchantments getAvailableEnchantmentResults getBlockEfficiency getDamageBonus getDamageProtection getDepthStrider getEnchantmentCost getEnchantmentId getEnchantmentLevel getEnchantments getFireAspect getFishingLuckBonus getFishingSpeedBonus getItemEnchantmentLevel getKnockbackBonus getLoyalty getMobLooting getRandomItemWith getRespiration getRiptide getSneakingSpeedBonus getSweepingDamageRatio hasAquaAffinity hasBindingCurse hasChanneling hasFrostWalker hasSilkTouch hasSoulSpeed hasVanishingCurse isEnchantmentCompatible runIterationOnInventory runIterationOnItem selectEnchantment setEnchantmentLevel setEnchantments storeEnchantment'.split(' ');

// Upstream files whose measured match of a scanned row is legal 1.20.1 / Seam Kit code, per row: file -> reason. Empty when no such file exists.
const LEGAL_UPSTREAM = {
  G1: { reason: 'the matches are the mod\'s own FormattedTextArea#setColor and a JEI builder setColor, legal in 1.20.1', files: ['main:client/jei/PrintingTableRecipeCategory.java', 'main:client/screen/BigBookScreen.java', 'main:client/screen/FancySignScreen.java'] },
  L2: { reason: 'the matches are the mod\'s own *DeferredHolder classes, which the port keeps (T8); a Neo DeferredHolder/Block/Item or DeferredRegister.Blocks form is flagged', files: ['main:client/jei/BCJeiPlugin.java', 'main:content/seat/SeatBackItem.java', 'main:util/block/ColoredWoodTypeBlockItem.java', 'main:util/block/WoodTypeBlockItem.java'] },
  L10: { reason: 'IEventBus, addListener( and the @EventBusSubscriber annotation exist in Forge 47 (as Mod.EventBusSubscriber); the NeoForge import of the bare annotation is flagged by row L1', files: ['api:api/lockandkey/RegisterLockAndKeyBehaviorEvent.java', 'api:api/woodtype/RegisterBibliocraftWoodTypesEvent.java', 'data:datagen/BCDatagen.java', 'main:Bibliocraft.java', 'main:client/BCClientEventHandler.java', 'main:client/BibliocraftClient.java', 'main:init/BCBlockEntities.java', 'main:init/BCBlocks.java', 'main:init/BCCreativeTabs.java', 'main:init/BCDataComponents.java', 'main:init/BCEntities.java', 'main:init/BCItems.java', 'main:init/BCMenus.java', 'main:init/BCRecipes.java', 'main:init/BCRegistries.java', 'main:init/BCSoundEvents.java'] },
  L11: { reason: 'IFluidHandler and FluidStack exist in Forge 47; their net.neoforged imports are flagged by row L1', files: ['main:content/printingtable/PrintingTableBlockEntity.java', 'main:content/printingtable/PrintingTableTank.java'] },
  T5: { reason: 'InteractionResultHolder.consume( is a vanilla 1.20.1 method, not the 1.21 ItemStack consume', files: ['main:content/slottedbook/SlottedBookItem.java'] },
};

// The scanned set, pinned a second time so that dropping a row from the table in patterns.mjs fails the control (a change needs both places and a review).
const PINNED = 'C3 C4 C6 C7 N1 N2 N3 N4 N6 S4 S5 I2 R1 R2 R5 R6 E2 G1 G2 G5 G6 G9 G10 L1 L2 L3 L4 L5 L6 L7 L8 L9 L10 L11 L12 T1 T2 T4 T5 T6 J2 J3 D1';

function run(args) {
  try { return { status: 0, stdout: execFileSync(process.execPath, [SELF, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
  catch (e) { return { status: e.status, stdout: String(e.stdout ?? '') }; }
}

function control() {
  const cases = [];
  const root = tmpDir('bc-residue');
  try {
    const up = upstreamFiles('52b2346');
    cases.push(['the scanned pattern ids are exactly the pinned list', [...scanned.map((p) => p.id)].sort().join(' ') === PINNED.split(' ').sort().join(' ')]);
    cases.push(['every scanned id has planted samples', scanned.every((p) => (SAMPLES[p.id] ?? []).length > 0)]);
    const dir = path.join(root, 'planted');
    fs.mkdirSync(dir); fs.mkdirSync(path.join(root, 'nested/deeper'), { recursive: true }); fs.mkdirSync(path.join(root, 'clean'));
    const planted = [];
    for (const p of scanned) {
      (SAMPLES[p.id] ?? []).forEach((line, k) => planted.push([`AD-${p.id} alternative ${k + 1}`, p.id, `S_${p.id}_${k}`, line]));
      const real = (() => { for (const [, text] of up) for (const l of text.split('\n')) if (l.match(p.scanRe ?? p.re)) return l; return null; })();
      if (real) planted.push([`AD-${p.id} real upstream line`, p.id, `U_${p.id}`, real]);
    }
    for (const [, , name, line] of planted) fs.writeFileSync(path.join(dir, `${name}.java`), `class Plant {\n  void g() {\n${line}\n  }\n}\n`);
    const out = run([dir]);
    for (const [label, id, name] of planted) cases.push([`${label} is flagged`, out.stdout.split('\n').some((l) => l.includes(`${name}.java:`) && l.includes(`: AD-${id} `))]);
    cases.push(['the run over the planted files exits 1', out.status === 1]);
    const cf = path.join(root, 'clean', 'Clean.java');
    fs.writeFileSync(cf, CLEAN);
    const rc = run([cf]);
    cases.push(['a clean 1.20.1 file with the near-miss legal forms passes (exit 0, RESIDUE OK)', rc.status === 0 && rc.stdout.includes('RESIDUE OK')]);
    fs.writeFileSync(path.join(root, 'nested/deeper/Deep.java'), 'class Deep { net.neoforged.fml.ModLoadingContext c; }\n');
    cases.push(['a hit in a nested directory is found when the parent directory is given', run([path.join(root, 'nested')]).stdout.includes('AD-L1')]);
    fs.writeFileSync(path.join(root, 'nested/Comment.java'), 'class C { /* uses ItemAbility here */ }\n');
    cases.push(['a 1.21 name inside a comment is flagged (raw text, like the measurement)', run([path.join(root, 'nested/Comment.java')]).stdout.includes('AD-L4')]);
    cases.push(['a missing path is an error (exit 2), not a pass', run([path.join(root, 'does-not-exist')]).status === 2]);
    // --owns-from over a small tree under --root
    const tree = path.join(root, 'tree');
    fs.mkdirSync(path.join(tree, 'forge/src/main/java/x/own'), { recursive: true }); fs.mkdirSync(path.join(tree, 'forge/src/main/java/x/other'), { recursive: true });
    fs.writeFileSync(path.join(tree, 'forge/src/main/java/x/own/A.java'), 'class A { net.neoforged.fml.X x; }\n');
    fs.writeFileSync(path.join(tree, 'forge/src/main/java/x/other/B.java'), 'class B { }\n');
    const led = (own) => { const f = path.join(root, `L${Math.random().toString(36).slice(2)}.md`); fs.writeFileSync(f, `# Gates\n\nOWNS: ${own}, port/notes/**\n`); return f; };
    const ro = run(['--root', tree, '--owns-from', led('forge/src/main/java/x/own/**')]);
    cases.push(['--owns-from scans exactly the owned files (the hit in own/ is found, exit 1)', ro.status === 1 && ro.stdout.includes('own/A.java') && !ro.stdout.includes('other/B.java')]);
    const rb = run(['--root', tree, '--owns-from', led('forge/src/main/java/x/other/**')]);
    cases.push(['--owns-from over a clean owned folder passes (exit 0)', rb.status === 0 && rb.stdout.includes('RESIDUE OK 1 files')]);
    cases.push(['--owns-from whose globs match no Java file is an error (exit 2)', run(['--root', tree, '--owns-from', led('forge/src/main/java/nowhere/**')]).status === 2]);
    const rp = run(['--plant', path.join(tree, 'forge/src/main/java/x/other/B.java')]);
    cases.push(['--plant prints PLANTED CAUGHT with the real counts (0 -> 1) for a clean file', rp.status === 0 && rp.stdout.includes('PLANTED CAUGHT') && rp.stdout.includes('0 -> 1 matches')]);
    cases.push(['an unknown option (a typo such as --owns-form) is an error (exit 2), never a pass', run(['--root', tree, '--owns-form', 'x']).status === 2]);
    fs.mkdirSync(path.join(root, 'nojava'));
    cases.push(['an explicit folder with no Java file is an error (exit 2), never RESIDUE OK 0 files', run([path.join(root, 'nojava')]).status === 2]);
    cases.push(['E2: a call to every EnchantmentHelper method that exists in 1.20.1 is not flagged', EH_LEGAL.every((n) => scanText(`var x = EnchantmentHelper.${n}(a, b);`).every((h) => h.id !== 'E2'))]);
    cases.push(['E2: a call to an EnchantmentHelper method 1.20.1 lacks (modifyDurabilityToRepairFromXp) is flagged', scanText('var i = EnchantmentHelper.modifyDurabilityToRepairFromXp(level, stack, 1);').some((h) => h.id === 'E2')]);
    cases.push(['N1 and N2 are told apart: a StreamCodec import is flagged only as AD-N1, a ByteBufCodecs import only as AD-N2', (() => { const a = scanText('import net.minecraft.network.codec.StreamCodec;'), b = scanText('import net.minecraft.network.codec.ByteBufCodecs;'); return a.length === 1 && a[0].id === 'N1' && b.length === 1 && b[0].id === 'N2'; })()]);
    // every upstream file whose measuring regex matches a scanned row must also hold a scan hit of that row, unless listed with a reason
    const cover = new Map();
    for (const [name, text] of up) for (const h of scanText(text)) { const k = name + '|' + h.id; cover.set(k, true); }
    for (const p of scanned) {
      const missed = up.filter(([name, text]) => text.match(p.re)?.length && !cover.has(name + '|' + p.id) && !(LEGAL_UPSTREAM[p.id]?.files ?? []).includes(name)).map(([name]) => name);
      cases.push([`AD-${p.id}: every upstream file with a measured match has a scan hit or a listed legal reason${missed.length ? ` (missed: ${missed.slice(0, 3).join(', ')})` : ''}`, missed.length === 0]);
    }
  } catch (e) { cases.push([`control setup: ${String(e.message).split('\n')[0]}`, false]); }
  finally { rmDir(root); }
  return reportControl('patterns', cases);
}

const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
// --plant <file>: a temp copy of the file with one 1.21-only line (a net.neoforged import) added must be flagged.
function plant(file) {
  if (!file || !fs.existsSync(file)) { console.error('RESIDUE ERROR: --plant needs an existing Java file'); return 2; }
  const root = tmpDir('bc-plant');
  try {
    const text = fs.readFileSync(file, 'utf8');
    const before = scanText(text).length;
    const copy = path.join(root, path.basename(file));
    const imp = 'import net.neoforged.fml.PlantedResidue;';
    fs.writeFileSync(copy, /^package [^;]*;/m.test(text) ? text.replace(/^(package [^;]*;)/m, `$1\n${imp}`) : `${imp}\n${text}`);
    const after = scanText(fs.readFileSync(copy, 'utf8'));
    if (after.length > before && after.some((h) => h.id === 'L1')) { console.log(`PLANTED CAUGHT ${path.basename(file)}: ${before} -> ${after.length} matches`); return 0; }
    console.error('PLANTED MISSED: the planted 1.21 import was not flagged'); return 1;
  } finally { rmDir(root); }
}

let cli;
try { cli = parseArgs(argv); } catch (e) { console.error(`RESIDUE ERROR: ${e.message}`); process.exit(2); }
const f = cli.flags;
if (f['--control']) process.exit(control());
else if (f['--compare'] || f['--upstream']) {
  if (!f['--upstream'] || !f['--compare']) { console.error('usage: residue.mjs --upstream <sha> --compare <API-DELTA.md>'); process.exit(2); }
  process.exit(compare(f['--upstream'], f['--compare']));
} else if (f['--plant']) process.exit(plant(f['--plant']));
else if (f['--owns-from']) process.exit(scan([], f['--owns-from']));
else process.exit(scan(cli.paths));
