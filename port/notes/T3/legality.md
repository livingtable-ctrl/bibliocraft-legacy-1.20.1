# T3: what the residue scan covers of the 68 measured patterns, and why 25 are not scanned

Result (coordinator ruling R5-1, T22 G1: the residue list is every row that has a 1.20.1 replacement): 43 rows are scanned (19 with the measuring regex, 24 with a narrowed regex that keeps only the 1.21-only part; the measuring regexes themselves are unchanged and all 68 are compared in G3, each printed with its status and reason). 25 are not scanned, for one of three reasons:
(a) 13 rows: the silent-override lint checks the declaration signature (S2, S3, I1, C5, O1-O6, G3, G4, G8);
(b) 3 rows: C1 (`in.get(DataComponents.X)` is legal through Seam Kit's ComponentReader/ComponentWriter), C2 (the mod's own BCDataComponents), N5 (IPayloadContext, PacketDistributor, PayloadRegistrar exist in Seam Kit or Forge 47; RegisterPayloadHandlersEvent is NeoForge-only and is caught by its net.neoforged import, row L1);
(c) 9 rows: the identifier is legal in 1.20.1 / Forge 47 / Seam Kit and no text form tells the 1.21 use apart (S1 HolderLookup.Provider used by 1.20.1 datagen, R3, R4, E1, E3, G7, T3, J1, D2). A left-over use of these fails javac as well, but that is not why they are unscanned: it is true of every scanned row too.

Review round 1 moved N4, L12, R2, L6 and the package rows C3, C6, N1, N2, N3, N6 into the scan (scanned on the 1.21 package name, which has no entry in the 1.20.1 jar, so the Seam Kit twins are not flagged).

Method: `javap -p` on the Minecraft 1.20.1 jar with Mojang names (the Gradle cache's mapped jar) and on DataFixerUpper 6.0.8, read-only, no Gradle run. A pattern is scanned only if its identifier cannot occur in correct 1.20.1 / Forge 47 / Seam Kit code. Every pattern stays in `--compare` (all 68 are counted against API-DELTA.md).

Checked against the jar (present in 1.20.1, so not scanned): `ResourceLocation.tryParse/tryBuild` (G5), `Particle#setColor` (G1), `Registries.ENCHANTMENT` (E1), `MultiPlayerGameMode#useItemOn` (I1), `Player#openMenu` (L6), `ItemStack#hurtAndBreak` (T5), `net.minecraft.world.inventory.RecipeHolder` interface (R2), `Block#getCloneItemStack`, `playerWillDestroy`, `appendHoverText` (the 1.20.1 shapes the lint accepts).

Checked absent in 1.20.1, so scanned: `Ingredient.CODEC*` and the `ItemStack` 1.21 codec constants (R5), `GuiGraphics#blitSprite` (G2), `DeltaTracker` and `Minecraft#getTimer` (G9), `DyeColor#getTextureDiffuseColor` (only the plural `getTextureDiffuseColors` exists; G10), `Item.Properties#component` (C4), `DataResult#getOrThrow()` without arguments (DFU 6.0.8 has only `getOrThrow(boolean, Consumer)`; D1), `SynchedEntityData.Builder`, `getDefaultGravity`, passenger and vehicle attachment points (T1), `TooltipContext` (T2), `PotionContents` (T6), `ItemInteractionResult` (I2), `CraftingInput`/`RecipeInput` (R1), `ItemAbility` (L4), `BlockBehaviour.Properties.ofFullCopy/ofLegacyCopy` (L8).

Legal through Seam Kit (same-named 1.20.1 classes the port imports): C1, C2, C3, C5 (its `ComponentReader`/`ComponentWriter` twins are accepted by the lint), C6, N1 to N6.

Narrowed rows: S4, S5, R6, E2, G1, G5, G6, L2, L3, L6, L10, L11, T4, T5, N4, L12, R2, C3, C6, N1, N2, N3, N6, C7. Absent in the jar: `RecipeOutput`, `ShapedRecipePattern`, `LevelBasedValue`, `JukeboxSong`, `JukeboxPlayable`, `ResourceLocation.parse/fromNamespaceAndPath/withDefaultNamespace`, `ItemStack.parse/isSameItemSameComponents/transmuteCopy`, the `VertexConsumer` setters `addVertex/setUv/setOverlay/setNormal`; `ModelResourceLocation.vanilla(` exists, so only `.inventory(` and `.standalone(` are flagged.

JEI (D2): all 25 distinct `mezz.jei.api` classes imported by upstream exist in the JEI 15.75 common and forge API jars, including `IRecipeWidget`, so no JEI row can be scanned.

Not checked in the jar, argued from Forge 47 (class names seen in the Forge 47.1.3 universal jar for G7, L11, L3): L2 (`DeferredRegister`), L3 (`getCapability(`), L10, L11, L12, G7, E2, E3, G6, R3, R4, R6, T3, T4, S1, S4, S5, J1 (Java 17 has `Comparator.reversed()` and `Deque.getFirst()`), D2 (JEI 15.75 is used). A wrong exclusion here costs a missed residue hit that javac still reports; the review may move any of them to the scan.
