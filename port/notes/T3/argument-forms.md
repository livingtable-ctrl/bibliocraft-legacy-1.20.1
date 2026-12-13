# R5-19: the three 1.21 argument forms on 1.20.1 / Forge 47.4.10 (javap)

Read-only javap; no Gradle run. Jars: the 1.20.1 Mojang-named mapped jar (Gradle cache, loom), Forge 47.4.10 universal jar.

| 1.21 form | 1.20.1 / Forge 47 signatures found | Result |
|---|---|---|
| `player.openMenu(provider, buffer consumer)` | Player and ServerPlayer: only `openMenu(MenuProvider)` (LocalPlayer: none). Forge's own jar has no `openMenu`/`hurtAndBreak` in any class (scan of every class in the universal jar: no hit). Forge 47 opens menus with the static `NetworkHooks.openScreen(ServerPlayer, MenuProvider, Consumer<FriendlyByteBuf>)` | does not compile |
| `deserializeNBT(provider, tag)` (and `serializeNBT(provider)`) | `INBTSerializable<T>`: `serializeNBT()` and `deserializeNBT(T)`. `ItemStackHandler`: `serializeNBT()`, `deserializeNBT(CompoundTag)`, `deserializeNBT(Tag)` | does not compile |
| `stack.hurtAndBreak(n, entity, EquipmentSlot)` | ItemStack: only `hurtAndBreak(int, T extends LivingEntity, Consumer<T>)` | does not compile |

Limit of this evidence: Forge's patches to vanilla classes (Player, ItemStack) sit in the userdev binpatches, which are not in the offline cache, so the Player/ItemStack rows read the unpatched mapped jar. Forge 47's patches to those two classes add no such overloads as far as the universal jar shows (it holds no Player or ItemStack class and no caller of such an overload); T22/the reviewer can recheck once the userdev jar is present. A compile on 1.20.1 is the final judge either way: these forms are left to javac (R5-19).
