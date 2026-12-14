# T8 cross-task contracts (answered by rulings R5-28 to R5-35; the stubs are listed at the end)

a. Capabilities (ruling R5-28): T8 attaches nothing; BCBlockEntity#getCapability (T9) exposes the item handler, PrintingTableBlockEntity#getCapability (T13) the iron printing table fluid handler.
b. Fluid: PrintingTableBlockEntity#getFluidCapability() must return a Forge IFluidHandler (T13).
c. Recipes: PrintingTableRecipe needs setId(ResourceLocation) (T13); serializers are Gson based on 1.20.1.
d. EnchantmentLevelsNumberProvider.Serializer nested class (T13) for LootNumberProviderType.
e. Sword pedestal (ruling R5-30): SwordPedestalItem lives in init/item (T8). T10 builds SwordPedestalBlock.DEFAULT_COLOR, the client tint, and T14, T15 (JEI) and T16 (BCRecipeProvider) every colour only through SwordPedestalItem.rgb(DyeColor) and DEFAULT_RGB, as plain RGB ints with no alpha byte (a 0xFF000000 mask would give a green pedestal a colour tag and stop it stacking with crafted green).
f. BCSoundEvents consumers: .value() becomes .get() (T9-T14).
g. FYI: ForgeConfigSpec has no gameRestart(); marked AD-L5.
h. FYI: ModLoader.postEvent in the mod constructor is unproven in game (T18).

## R5-35 stubs (T8 edits outside OWNS, contract signatures only, each marked `// CONTRACT R5-35 (T8 stub; T12 or T13 keep this signature)`)
- content/bigbook/BigBookCloningRecipe.java: added constructor (ResourceLocation, CraftingBookCategory)
- content/typewriter/TypewriterPageCloningRecipe.java: added constructor (ResourceLocation, CraftingBookCategory)
- content/printingtable/PrintingTableRecipe.java: added field id, final getId(), final setId(ResourceLocation) (set once)
- content/printingtable/EnchantmentLevelsNumberProvider.java: no edit, CODEC already exists with the upstream name
