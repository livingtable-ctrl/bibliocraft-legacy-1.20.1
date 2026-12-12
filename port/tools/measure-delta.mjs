#!/usr/bin/env node
// Measures the 1.21.1 -> 1.20.1 API delta of Bibliocraft Legacy from a read-only clone of upstream.
// Usage (from the project root):
//   node ports/bibliocraft/plan/tools/measure-delta.mjs [--src repos/bibliocraft-legacy]            -> prints API-DELTA markdown
//   node ports/bibliocraft/plan/tools/measure-delta.mjs --write ports/bibliocraft/plan/API-DELTA.md  -> writes it
//   node ports/bibliocraft/plan/tools/measure-delta.mjs --check ports/bibliocraft/plan/API-DELTA.md  -> DELTA OK <n> rows, or exit 1
//   node ports/bibliocraft/plan/tools/measure-delta.mjs --control ports/bibliocraft/plan/API-DELTA.md -> plants faults, CONTROL OK
// The clone must be upstream version/1.21.1 at 52b2346a13ca9406a0ff3c24c07dfd6e4414d159; anything else exits 1.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const BASE_SHA = '52b2346a13ca9406a0ff3c24c07dfd6e4414d159';
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const SRC = opt('--src') ?? 'repos/bibliocraft-legacy';
const PKG = 'com/github/minecraftschurlimods/bibliocraft/';

// [id, rule (codemod report ids), what it is, regex (global), source sets]
const JAVA = [
  // Data components (Seam Kit)
  ['C1', 'K2', 'stack component calls `.get/set/has/remove/getOrDefault/update(<type>`', /\.(get|set|has|remove|getOrDefault|update)\(\s*(BCDataComponents|DataComponents)\./g],
  ['C2', 'K5', 'custom component types `BCDataComponents.X`', /\bBCDataComponents\.[A-Z_]+/g],
  ['C3', 'K1', 'vanilla `DataComponents.X`', /\bDataComponents\.[A-Z_]+/g],
  ['C4', 'K6', '`Item.Properties#component(` defaults', /\.component\(/g],
  ['C5', 'K8', 'implicit components `applyImplicitComponents/collectImplicitComponents/removeComponentsFromTag`', /\b(applyImplicitComponents|collectImplicitComponents|removeComponentsFromTag)\(/g],
  ['C6', 'K1', 'component value classes (`DyedItemColor`, `ItemContainerContents`, `WritableBookContent`, `WrittenBookContent`, `ItemEnchantments`, `CustomData`, `Filterable`)', /\b(DyedItemColor|ItemContainerContents|WritableBookContent|WrittenBookContent|ItemEnchantments|CustomData|Filterable)\b/g],
  ['C7', 'manual', 'raw component maps (`DataComponentMap`, `DataComponentPatch`, `getComponents()`, `applyComponents`)', /\b(DataComponentMap|DataComponentPatch|getComponents\(\)|applyComponents)\b/g],
  // Networking (Seam Kit)
  ['N1', 'K1', '`StreamCodec`', /\bStreamCodec\b/g],
  ['N2', 'K1', '`ByteBufCodecs`', /\bByteBufCodecs\b/g],
  ['N3', 'K1', '`CustomPacketPayload`', /\bCustomPacketPayload\b/g],
  ['N4', 'K3', 'vanilla stream-codec constants (`X.STREAM_CODEC`, `X.OPTIONAL_STREAM_CODEC`, ...)', /\b(ItemStack|BlockPos|GlobalPos|ComponentSerialization|ResourceLocation|UUIDUtil|Ingredient|FluidStack|Style\.Serializer|ResourceKey|DataComponentType)\.(\w+_)?STREAM_CODEC\b/g],
  ['N5', 'K1/K7', 'NeoForge payload API (`IPayloadContext`, `PacketDistributor`, `PayloadRegistrar`, `RegisterPayloadHandlersEvent`)', /\b(IPayloadContext|PacketDistributor|PayloadRegistrar|RegisterPayloadHandlersEvent)\b/g],
  ['N6', 'K1', '`RegistryFriendlyByteBuf`', /\bRegistryFriendlyByteBuf\b/g],
  // Save / load
  ['S1', 'V1', '`HolderLookup.Provider`', /\bHolderLookup\.Provider\b/g],
  ['S2', 'V1', '`loadAdditional` / `saveAdditional`', /\b(loadAdditional|saveAdditional)\(/g],
  ['S3', 'V1', '`getUpdateTag` / `handleUpdateTag` / `onDataPacket`', /\b(getUpdateTag|handleUpdateTag|onDataPacket)\(/g],
  ['S4', 'V1', '`ItemStack.parse/parseOptional` and `ContainerHelper.save/loadAllItems`', /\b(ItemStack\.parse(Optional)?|ContainerHelper\.(save|load)AllItems)\(/g],
  ['S5', 'V1', '`serializeNBT(` / `deserializeNBT(` (item handlers, provider argument)', /\b(serializeNBT|deserializeNBT)\(/g],
  // Interaction
  ['I1', 'V11', '`useItemOn` / `useWithoutItem`', /\b(useItemOn|useWithoutItem)\(/g],
  ['I2', 'V11', '`ItemInteractionResult`', /\bItemInteractionResult\b/g],
  // Recipes
  ['R1', 'V10', '`RecipeInput` / `CraftingInput`', /\b(RecipeInput|CraftingInput)\b/g],
  ['R2', 'V10', '`RecipeHolder`', /\bRecipeHolder\b/g],
  ['R3', 'manual', '`RecipeSerializer`', /\bRecipeSerializer\b/g],
  ['R4', 'manual', '`MapCodec`', /\bMapCodec\b/g],
  ['R5', 'manual', '1.21 codec constants on `Ingredient` / `ItemStack` (`CODEC_NONEMPTY`, `OPTIONAL_CODEC`, `STRICT_CODEC`, `SINGLE_ITEM_CODEC`)', /\b(Ingredient\.CODEC(_NONEMPTY)?|ItemStack\.(OPTIONAL_CODEC|STRICT_CODEC|SINGLE_ITEM_CODEC))\b/g],
  ['R6', 'manual', 'datagen recipe output (`RecipeOutput`, `RecipeBuilder`, `ShapedRecipePattern`)', /\b(RecipeOutput|RecipeBuilder|ShapedRecipePattern)\b/g],
  // Enchantments
  ['E1', 'V7', '`Holder<Enchantment>` / `ResourceKey<Enchantment>` / `Registries.ENCHANTMENT`', /\b(Holder<Enchantment>|ResourceKey<Enchantment>|Registries\.ENCHANTMENT)\b/g],
  ['E2', 'V7', '`LevelBasedValue` / `EnchantmentHelper` calls', /\b(LevelBasedValue|EnchantmentHelper\.\w+)\b/g],
  ['E3', 'manual', '`LootNumberProviderType` / `NumberProvider`', /\b(LootNumberProviderType|NumberProvider)\b/g],
  // Rendering and GUI
  ['G1', 'V3', 'VertexConsumer 1.21 setters (`addVertex`, `setColor`, `setUv`, `setOverlay`, `setLight`, `setNormal`)', /\.(addVertex|setColor|setUv[12]?|setOverlay|setLight|setNormal)\(/g],
  ['G2', 'manual', '`blitSprite` (1.20.2 GUI sprite atlas)', /\bblitSprite\(/g],
  ['G3', 'V9', '`renderBackground(`', /\brenderBackground\(/g],
  ['G4', 'V9', '`mouseScrolled(`', /\bmouseScrolled\(/g],
  ['G5', 'K4', '`ResourceLocation.fromNamespaceAndPath/parse/withDefaultNamespace/tryParse/tryBuild`', /\bResourceLocation\.(fromNamespaceAndPath|parse|withDefaultNamespace|tryParse|tryBuild)\(/g],
  ['G6', 'manual', '`ModelResourceLocation`', /\bModelResourceLocation\b/g],
  ['G7', 'manual', 'model loader API (`IGeometryLoader`, `IUnbakedGeometry`, `IDynamicBakedModel`, `ModelData`, `ElementsModel`, `IGeometryBakingContext`)', /\b(IGeometryLoader|IUnbakedGeometry|IDynamicBakedModel|ModelData|ElementsModel|IGeometryBakingContext)\b/g],
  ['G8', 'manual', '`getRenderBoundingBox` (on the renderer in NeoForge 21, on the block entity in Forge 47)', /\bgetRenderBoundingBox\(/g],
  ['G9', 'manual', 'frame timing (`DeltaTracker`, `getGameTimeDeltaPartialTick`, `getTimer()`)', /\b(DeltaTracker|getGameTimeDeltaPartialTick|getTimer\(\))/g],
  ['G10', 'manual', '1.21 dye colour ints (`getTextureDiffuseColor`)', /\bgetTextureDiffuseColor\(/g],
  // Registration and NeoForge
  ['L1', 'L2', '`net.neoforged` references', /\bnet\.neoforged\.[\w.]+/g],
  ['L2', 'L3', '`DeferredHolder` / `DeferredBlock` / `DeferredItem` / `DeferredRegister` (also the custom `ColoredDeferredHolder`, `WoodTypeDeferredHolder`)', /\b\w*Deferred(Holder|Block|Item|Register)\w*/g],
  ['L3', 'L4', 'capabilities (`Capabilities.`, `RegisterCapabilitiesEvent`, `getCapability(`, `BlockCapability`, `getItemCapability`, `getFluidCapability`)', /\b(Capabilities\.\w+|RegisterCapabilitiesEvent|getCapability\(|BlockCapability|getItemCapability|getFluidCapability)/g],
  ['L4', 'manual', '`ItemAbility` / `ItemAbilities`', /\b(ItemAbility|ItemAbilities)\b/g],
  ['L5', 'L2', 'config (`ModConfigSpec`, `IConfigScreenFactory`, `ConfigurationScreen`)', /\b(ModConfigSpec|IConfigScreenFactory|ConfigurationScreen)\b/g],
  ['L6', 'manual', 'menus with extra data (`IMenuTypeExtension`, `openMenu(`)', /\b(IMenuTypeExtension|openMenu\()/g],
  ['L7', 'manual', 'NeoForge test framework (`testframework`)', /\btestframework\b/g],
  ['L8', 'L2', '`Properties.ofFullCopy` / `ofLegacyCopy`', /\bof(Full|Legacy)Copy\(/g],
  ['L9', 'manual', 'block / item codecs (`codec()`, `simpleCodec`)', /\b(MapCodec<[^>]*>\s+codec\(\)|simpleCodec\()/g],
  ['L10', 'L2', 'event bus wiring (`IEventBus`, `@EventBusSubscriber`, `NeoForge.EVENT_BUS`, `addListener(`)', /\b(IEventBus|EventBusSubscriber|NeoForge\.EVENT_BUS|addListener\()/g],
  ['L11', 'L2', 'NeoForge fluids (`FluidStack`, `FluidTank`, `SimpleFluidContent`, `IFluidHandler`)', /\b(FluidStack|FluidTank|SimpleFluidContent|IFluidHandler)\b/g],
  ['L12', 'L7', 'convention tags in code (`Tags.Items/Blocks/Fluids.X`)', /\bTags\.(Items|Blocks|Fluids)\.[A-Z_]+/g],
  // Entities and items
  ['T1', 'manual', 'entity 1.20.5 API (`SynchedEntityData.Builder`, passenger/vehicle attachment points, `getDefaultGravity`)', /\b(SynchedEntityData\.Builder|getPassengerAttachmentPoint|getPassengerRidingPosition|getVehicleAttachmentPoint|getDefaultGravity|EntityAttachment)\b/g],
  ['T2', 'V2', '`TooltipContext`', /\bTooltipContext\b/g],
  ['T3', 'manual', 'holder-typed vanilla constants (`Holder<SoundEvent>`, `Holder<MobEffect>`, `Holder<Attribute>`, `Holder<ArmorMaterial>`)', /\bHolder<(SoundEvent|MobEffect|Attribute|ArmorMaterial)>/g],
  ['T4', 'manual', 'jukebox songs and records (`JukeboxSong`, `JukeboxPlayable`, `RecordItem`)', /\b(JukeboxSong|JukeboxPlayable|RecordItem)\b/g],
  ['T5', 'manual', '1.20.5 item stack helpers (`isSameItemSameComponents`, `transmuteCopy`, `consume(`, `hurtAndBreak(`)', /\b(isSameItemSameComponents|transmuteCopy|\.consume\(|hurtAndBreak\()/g],
  ['T6', 'manual', 'potion contents (`PotionContents`)', /\bPotionContents\b/g],
  // Override signatures that changed between 1.20.1 and 1.21.1 (an un-annotated one compiles as a new method nothing calls)
  ['O1', 'lint', '`getCloneItemStack(` (`LevelReader` in 1.21, `BlockGetter` in 1.20.1)', /\bgetCloneItemStack\(/g],
  ['O2', 'lint', '`playerWillDestroy(` (returns `BlockState` since 1.20.2, `void` in 1.20.1)', /\bplayerWillDestroy\(/g],
  ['O3', 'lint', '`appendHoverText(`', /\bappendHoverText\(/g],
  ['O4', 'lint', '`getToolModifiedState(` (`ItemAbility` vs `ToolAction`)', /\bgetToolModifiedState\(/g],
  ['O5', 'lint', '`defineSynchedData(` (builder argument since 1.20.5)', /\bdefineSynchedData\(/g],
  ['O6', 'lint', 'recipe `assemble(` / `getResultItem(` (provider vs `RegistryAccess`)', /\b(assemble|getResultItem)\(/g],
  // Java 21 and DFU
  ['J1', 'V4', 'sequenced-collection calls (`getFirst()`, `getLast()`, `removeFirst()`, `removeLast()`, `reversed()`)', /\.(getFirst|getLast|removeFirst|removeLast|reversed)\(\)/g],
  ['J2', 'V4', '`Math.clamp`', /\bMath\.clamp\(/g],
  ['J3', 'V5', 'switch / record patterns (`case X x ->`, `case null`, `instanceof X(`)', /\b(case\s+[A-Z]\w*(<[^>]*>)?\s+[a-z]\w*\s*(->|:)|case\s+null\b|instanceof\s+[A-Z]\w*\()/g],
  ['D1', 'K9', 'DFU 7 (`getOrThrow()`, `Codec.string(`, `sizeLimitedListOf`, bounded `listOf(n`)', /(getOrThrow\(\)|Codec\.string\(|sizeLimitedListOf\(|listOf\(\d)/g],
  ['D2', 'manual', 'JEI API references (`mezz.jei.api`)', /\bmezz\.jei\.api\.[\w.]+/g],
];

function sh(cmd, a, cwd) { return execFileSync(cmd, a, { cwd, encoding: 'utf8' }).trim(); }

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

function shortName(abs, root) {
  let rel = path.relative(root, abs).split(path.sep).join('/');
  rel = rel.replace(/^src\/(\w+)\/java\//, '$1:').replace(PKG, '');
  return rel;
}

export function measure(root, extra = []) {
  const head = sh('git', ['rev-parse', 'HEAD'], root);
  if (head !== BASE_SHA) throw new Error(`clone HEAD is ${head}, expected ${BASE_SHA}`);
  const javaFiles = ['main', 'api', 'data', 'test'].flatMap((s) => walk(path.join(root, 'src', s, 'java')).filter((f) => f.endsWith('.java')));
  javaFiles.sort();
  const sizes = {};
  for (const s of ['main', 'api', 'data', 'test']) {
    const fl = javaFiles.filter((f) => f.includes(path.join('src', s, 'java')));
    sizes[s] = { files: fl.length, lines: fl.reduce((n, f) => n + fs.readFileSync(f, 'utf8').split('\n').length - 1, 0) };
  }
  const texts = javaFiles.map((f) => [f, fs.readFileSync(f, 'utf8')]).concat(extra.map(([n, t]) => [path.join(root, 'src/main/java', PKG, n), t]));
  const rows = JAVA.map(([id, rule, what, re]) => {
    const files = [];
    let occ = 0;
    for (const [f, t] of texts) {
      const m = t.match(re);
      if (m && m.length) { files.push([shortName(f, root), m.length]); occ += m.length; }
    }
    return { id, rule, what, files, occ };
  });

  // Resources
  const gen = path.join(root, 'src/main/generated');
  const res = path.join(root, 'src/main/resources');
  const genFiles = walk(gen).sort();
  const resFiles = walk(res).sort();
  const rel = (f, base) => path.relative(base, f).split(path.sep).join('/');
  const genRel = genFiles.map((f) => rel(f, gen));
  const read = (f) => fs.readFileSync(f, 'utf8');
  const jsonGen = genFiles.filter((f) => f.endsWith('.json')).map((f) => [rel(f, gen), read(f)]);
  const cnt = (pred) => genRel.filter(pred).length;
  const grepFiles = (re) => jsonGen.filter(([, t]) => re.test(t)).length;
  const cTags = {};
  for (const [, t] of jsonGen) for (const m of t.matchAll(/"#?c:([a-z_/]+)"/g)) cTags[m[1]] = (cTags[m[1]] ?? 0) + 1;
  const resJson = resFiles.filter((f) => f.endsWith('.json'));
  const r = {
    generatedTotal: genFiles.length,
    blockstates: cnt((p) => p.startsWith('assets/bibliocraft/blockstates/')),
    blockModels: cnt((p) => p.startsWith('assets/bibliocraft/models/block/')),
    itemModels: cnt((p) => p.startsWith('assets/bibliocraft/models/item/')),
    lang: cnt((p) => p.startsWith('assets/bibliocraft/lang/')),
    recipes: cnt((p) => /^data\/[^/]+\/recipe\//.test(p)),
    advancements: cnt((p) => /^data\/[^/]+\/advancement\//.test(p)),
    lootTables: cnt((p) => /^data\/[^/]+\/loot_table\//.test(p)),
    tagsItem: cnt((p) => /^data\/[^/]+\/tags\/item\//.test(p)),
    tagsBlock: cnt((p) => /^data\/[^/]+\/tags\/block\//.test(p)),
    tagsEnchantment: cnt((p) => /^data\/[^/]+\/tags\/enchantment\//.test(p)),
    singularFolderFiles: cnt((p) => /^data\/[^/]+\/(recipe|advancement|loot_table|tags\/item|tags\/block)\//.test(p)),
    cTagFiles: grepFiles(/"#?c:[a-z_/]+"/),
    cTagDistinct: Object.keys(cTags).length,
    neoforgeKeyFiles: grepFiles(/neoforge:/),
    neoforgeConditions: grepFiles(/"neoforge:conditions"/),
    neoforgeIntersection: grepFiles(/"neoforge:intersection"/),
    copyComponents: grepFiles(/"minecraft:copy_components"/),
    resultIdShape: grepFiles(/"result":\s*\{[^}]*"id":/),
    advancementStringItems: grepFiles(/"items":\s*"/),
    dyeableTag: cnt((p) => p === 'data/minecraft/tags/item/dyeable.json'),
    recipeDataComponents: grepFiles(/"data_components?"\s*:/),
    tableLoaderModels: grepFiles(/"loader":\s*"bibliocraft:table"/),
    handMadeTotal: resFiles.length,
    handMadeJson: resJson.length,
    handMadePng: resFiles.filter((f) => f.endsWith('.png')).length,
    guiSprites: resFiles.filter((f) => rel(f, res).startsWith('assets/bibliocraft/textures/gui/sprites/')).length,
    handMadeLoaderModels: resJson.filter((f) => /"loader"/.test(read(f))).length,
    accessTransformerLines: read(path.join(res, 'META-INF/accesstransformer.cfg')).split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).length,
    serviceFiles: walk(path.join(res, 'META-INF/services')).length,
  };
  return { head, sizes, rows, res: r, cTags };
}

export function render(m) {
  const L = [];
  L.push('# API delta, measured (generated by `tools/measure-delta.mjs`; do not edit by hand)');
  L.push('');
  L.push('Row ids carry the prefix `AD-` (API delta) so they never clash with task ids (T1...) or gate ids (G1...). An `API-DIFF` mark in port code names one of them, or a section heading plus API name of seamkit/NOTES/api-differences.md.');
  L.push('');
  L.push(`Upstream \`MinecraftschurliMods/Bibliocraft-Legacy\`, branch \`version/1.21.1\`, commit \`${m.head}\`. "files" counts files with at least one match, "occ" counts matches. Source sets: main, api, data (datagen), test. File names drop \`src/<set>/java/com/github/minecraftschurlimods/bibliocraft/\`.`);
  L.push('');
  L.push('## Size');
  L.push('');
  L.push('| Source set | Java files | Lines |');
  L.push('|---|---|---|');
  for (const [s, v] of Object.entries(m.sizes)) L.push(`| ${s} | ${v.files} | ${v.lines} |`);
  L.push('');
  L.push('## Java patterns');
  L.push('');
  L.push('| Id | Codemod rule | Pattern | Files | Occ |');
  L.push('|---|---|---|---|---|');
  for (const r of m.rows) L.push(`| AD-${r.id} | ${r.rule} | ${r.what} | ${r.files.length} | ${r.occ} |`);
  L.push('');
  L.push('## Resources');
  L.push('');
  L.push('| Measure | Count |');
  L.push('|---|---|');
  for (const [k, v] of Object.entries(m.res)) L.push(`| ${k} | ${v} |`);
  L.push('');
  L.push('### `c:` convention tags in generated data (tag: occurrences)');
  L.push('');
  L.push(Object.entries(m.cTags).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => `\`c:${k}\` ${v}`).join(', '));
  L.push('');
  L.push('## File lists per pattern');
  L.push('');
  for (const r of m.rows) {
    L.push(`- **AD-${r.id}** (${r.files.length} files): ${r.files.length ? r.files.map(([f, n]) => `${f} (${n})`).join(', ') : 'none'}`);
  }
  L.push('');
  return L.join('\n');
}

function main() {
  const root = path.resolve(SRC);
  let m;
  try { m = measure(root); } catch (e) { console.error('DELTA FAIL: ' + e.message); process.exit(1); }
  const text = render(m);
  const w = opt('--write');
  const c = opt('--check');
  const ctl = opt('--control');
  if (w) { fs.writeFileSync(w, text); console.log(`wrote ${w}`); return; }
  if (c) {
    const have = fs.readFileSync(c, 'utf8').replace(/\r\n/g, '\n');
    if (have !== text) {
      const a = have.split('\n'), b = text.split('\n');
      const i = a.findIndex((l, k) => l !== b[k]);
      console.error(`DELTA MISMATCH at line ${i + 1}:\n  file:     ${a[i]}\n  measured: ${b[i]}`);
      process.exit(1);
    }
    console.log(`DELTA OK ${m.rows.length} java rows, ${Object.keys(m.res).length} resource rows, base ${m.head.slice(0, 7)}`);
    return;
  }
  if (ctl) {
    // Planted faults: (1) one count in the committed file changed, (2) a clone at the wrong commit, (3) a pattern hit added to a copied source file.
    const good = fs.readFileSync(ctl, 'utf8').replace(/\r\n/g, '\n');
    let caught = 0;
    const bad1 = good.replace(/\| AD-I1 \| V11 \| ([^|]+)\| (\d+) \|/, (s, w, n) => `| AD-I1 | V11 | ${w}| ${Number(n) + 1} |`);
    if (bad1 !== good && bad1 !== text) caught++;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-delta-'));
    try {
      fs.mkdirSync(path.join(tmp, 'src/main/java'), { recursive: true });
      sh('git', ['init', '-q'], tmp);
      fs.writeFileSync(path.join(tmp, 'a.txt'), 'x');
      sh('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', 'add', '.'], tmp);
      sh('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-qm', 'x'], tmp);
      try { measure(tmp); } catch { caught++; }
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    const planted = measure(root, [['PlantedFault.java', 'class PlantedFault { void useItemOn() {} }']]);
    if (render(planted) !== good) caught++;
    if (text !== good) { console.error('CONTROL FAIL: the committed file does not match the clean measurement'); process.exit(1); }
    if (caught !== 3) { console.error(`CONTROL FAIL: ${caught}/3 faults caught`); process.exit(1); }
    console.log('CONTROL OK 3/3 faults caught');
    return;
  }
  process.stdout.write(text);
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/').replace(/^([A-Za-z]):/, '/$1:')}` || process.argv[1].endsWith('measure-delta.mjs')) main();
