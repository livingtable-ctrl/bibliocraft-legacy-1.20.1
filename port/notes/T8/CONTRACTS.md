# T8 cross-task contracts (open until the coordinator answers)

a. Capabilities: T8 attaches providers via AttachCapabilitiesEvent (14 item-handler BE types, iron printing table fluid). Needs T9 to confirm BCBlockEntity does not duplicate it, and the method names (residue flags getItemCapability/getFluidCapability).
b. Fluid: PrintingTableBlockEntity#getFluidCapability() must return a Forge IFluidHandler (T13).
c. Recipes: PrintingTableRecipe needs setId(ResourceLocation) (T13); serializers are Gson based on 1.20.1.
d. EnchantmentLevelsNumberProvider.Serializer nested class (T13) for LootNumberProviderType.
e. Sword pedestal item class implementing DyeableLeatherItem: owner and name (T10 package, BCItems is T8).
f. BCSoundEvents consumers: .value() becomes .get() (T9-T14).
g. FYI: ForgeConfigSpec has no gameRestart(); marked AD-L5.
h. FYI: ModLoader.postEvent in the mod constructor is unproven in game (T18).
