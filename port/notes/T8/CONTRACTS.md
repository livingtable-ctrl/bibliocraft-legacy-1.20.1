# T8 cross-task contracts (answered by rulings R5-28 to R5-35; the stubs are listed at the end)

a. Capabilities (ruling R5-28): T8 attaches nothing; BCBlockEntity#getCapability (T9) exposes the item handler, PrintingTableBlockEntity#getCapability (T13) the iron printing table fluid handler.
b. Fluid: PrintingTableBlockEntity#getFluidCapability() must return a Forge IFluidHandler (T13).
c. Recipes: PrintingTableRecipe needs setId(ResourceLocation) (T13); serializers are Gson based on 1.20.1.
d. EnchantmentLevelsNumberProvider.Serializer nested class (T13) for LootNumberProviderType.
e. Sword pedestal (rulings R5-30, R6-2, R6-3): SwordPedestalItem lives in init/item (T8). T10 builds SwordPedestalBlock.DEFAULT_COLOR, the client tint, and T14, T15 (JEI) and T16 (BCRecipeProvider) every colour only through the helpers `SwordPedestalItem.rgb(DyeColor)` (plain 24 bits), `SwordPedestalItem.argb(DyeColor)` (with the opaque alpha byte) and `DEFAULT_RGB` (= argb(GREEN) = 0xFF5E7C16, name kept). Pedestals Bibliocraft makes store the colour WITH its opaque alpha (the creative tab does), so vanilla prints `#FFRRGGBB`; T10 keeps the full int, alpha included, through save, load and the dropped item; T16 writes upstream's recipe colour values unchanged (for example -12827478). Colours are compared EXACTLY (no masking of the alpha byte), as 1.21.1 compares its DyedItemColor: SwordPedestalBlock.DEFAULT_COLOR = DEFAULT_RGB; a pedestal dyed green in a crafting grid (alpha 0, 0x005E7C16) is NOT the default, keeps its colour through place and break and reads `#5E7C16`; a pedestal that equals the default exactly carries no colour tag, so it stacks with an undyed one. The tint ignores the alpha byte.
f. BCSoundEvents consumers: .value() becomes .get() (T9-T14).
g. FYI: ForgeConfigSpec has no gameRestart(); marked AD-L5.
h. FYI: ModLoader.postEvent in the mod constructor is unproven in game (T18).
i. Client entry point (T14): Bibliocraft.java calls `new BibliocraftClient(ModLoadingContext.get().getActiveContainer(), bus)` on the client dist. BibliocraftClient drops its `@Mod(... dist = Dist.CLIENT)` annotation (the mod has one @Mod class), keeps a constructor taking `(net.minecraftforge.fml.ModContainer, net.minecraftforge.eventbus.api.IEventBus)` and registers the CLIENT config through Forge's API.

## R5-35 stubs (T8 edits outside OWNS, contract signatures only, each marked `// CONTRACT R5-35 (T8 stub; T12 or T13 keep this signature)`)
- content/bigbook/BigBookCloningRecipe.java: added constructor (ResourceLocation, CraftingBookCategory)
- content/typewriter/TypewriterPageCloningRecipe.java: added constructor (ResourceLocation, CraftingBookCategory)
- content/printingtable/PrintingTableRecipe.java: added field id, final getId(), final setId(ResourceLocation) (set once)
- content/printingtable/EnchantmentLevelsNumberProvider.java: no edit, CODEC already exists with the upstream name

## T17 contracts (ruling R5-38; the controls for R5-36 and R5-37 live in GameTests)
- Loot table conditions (init/LootTableConditions.java): a loot table whose `forge:conditions` fail (for example `forge:false`) loads as the empty table; one whose conditions hold (`forge:true`) loads normally; a table without conditions is unchanged. Also run after a `/reload`: the later reload's result, not an earlier one, decides each table.
- Loot table conditions, fail-open paths (R5-42, no unit control is possible in T8's owned paths): a table with `forge:conditions` = [`forge:no_such_condition`] loads unchanged and logs one ERROR naming it; with a test listener ordered BEFORE Bibliocraft's that sleeps 31 s in reload() (T17 asserts only that no table loads) the reload logs ONE ERROR after about 30 s and every table loads unchecked without a further wait (a listener that throws instead aborts the reload: nothing loads).
- Sword pedestal tooltips (R6-2, replaces R5-43's rewrite): with advanced tooltips a creative-tab pedestal (not green) reads `#FFRRGGBB`, a pedestal dyed in a crafting grid with vanilla dyes reads `#RRGGBB`, an undyed one reads `#FF5E7C16`.
- Sword pedestal text: `SwordPedestalItem.colorText(SwordPedestalItem.DEFAULT_RGB)` equals `#FF5E7C16`; the undyed line is added by `SwordPedestalItem.onTooltip` (ItemTooltipEvent, R6-6) before the lore lines and the advanced extras, and is hidden only by the DYE hide flag.
- Registry runtime gate (ruling R6-5, owed by T17): ids.mjs is a static scan with a stated scope; T17 owes a GameTest or server-run check that dumps every `bibliocraft` registry entry and compares it with the full id list expanded from 1.21.1. That check is the complete one.
- T13: the `PrintingTableRecipe.getId()` stub (R5-35) throws when the id is unset: keep it unreachable for recipes built outside the serializer.
