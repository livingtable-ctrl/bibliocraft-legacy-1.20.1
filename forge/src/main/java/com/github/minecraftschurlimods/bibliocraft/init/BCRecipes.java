package com.github.minecraftschurlimods.bibliocraft.init;

import com.github.minecraftschurlimods.bibliocraft.content.bigbook.BigBookCloningRecipe;
import com.github.minecraftschurlimods.bibliocraft.content.printingtable.EnchantmentLevelsNumberProvider;
import com.github.minecraftschurlimods.bibliocraft.content.printingtable.PrintingTableBindingTypewriterPagesRecipe;
import com.github.minecraftschurlimods.bibliocraft.content.printingtable.PrintingTableCloningRecipe;
import com.github.minecraftschurlimods.bibliocraft.content.printingtable.PrintingTableCloningWithEnchantmentsRecipe;
import com.github.minecraftschurlimods.bibliocraft.content.printingtable.PrintingTableMergingRecipe;
import com.github.minecraftschurlimods.bibliocraft.content.printingtable.PrintingTableRecipe;
import com.github.minecraftschurlimods.bibliocraft.content.typewriter.TypewriterPageCloningRecipe;
import com.github.minecraftschurlimods.bibliocraft.util.BCUtil;
import com.google.gson.JsonDeserializationContext;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonSerializationContext;
import com.google.gson.JsonParseException;
import com.mojang.serialization.JsonOps;
import com.mojang.serialization.MapCodec;
import io.github.livingtablectrl.seamkit.codec.RegistryFriendlyByteBuf;
import io.github.livingtablectrl.seamkit.codec.StreamCodec;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.RecipeSerializer;
import net.minecraft.world.item.crafting.RecipeType;
import net.minecraft.world.item.crafting.SimpleCraftingRecipeSerializer;
import net.minecraft.world.level.storage.loot.Serializer;
import net.minecraft.world.level.storage.loot.providers.number.LootNumberProviderType;
import net.minecraft.world.level.storage.loot.providers.number.NumberProvider;
import net.minecraft.core.RegistryAccess;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.registries.RegistryObject;

import java.util.function.Supplier;

public interface BCRecipes {
    RegistryObject<RecipeType<PrintingTableRecipe>> PRINTING_TABLE = BCRegistries.RECIPE_TYPES.register("printing_table", () -> RecipeType.simple(BCUtil.bcLoc("printing_table")));

    Supplier<RecipeSerializer<BigBookCloningRecipe>> BIG_BOOK_CLONING =
            BCRegistries.RECIPE_SERIALIZERS.register("big_book_cloning", () -> new SimpleCraftingRecipeSerializer<>(BigBookCloningRecipe::new));
    Supplier<RecipeSerializer<TypewriterPageCloningRecipe>> TYPEWRITER_PAGE_CLONING =
            BCRegistries.RECIPE_SERIALIZERS.register("typewriter_page_cloning", () -> new SimpleCraftingRecipeSerializer<>(TypewriterPageCloningRecipe::new));
    Supplier<RecipeSerializer<PrintingTableBindingTypewriterPagesRecipe>> PRINTING_TABLE_BINDING_TYPEWRITER_PAGES =
            BCRegistries.RECIPE_SERIALIZERS.register("printing_table_binding_typewriter_pages", serializer(PrintingTableBindingTypewriterPagesRecipe.CODEC, PrintingTableBindingTypewriterPagesRecipe.STREAM_CODEC));
    Supplier<RecipeSerializer<PrintingTableCloningRecipe>> PRINTING_TABLE_CLONING =
            BCRegistries.RECIPE_SERIALIZERS.register("printing_table_cloning", serializer(PrintingTableCloningRecipe.CODEC, PrintingTableCloningRecipe.STREAM_CODEC));
    Supplier<RecipeSerializer<PrintingTableCloningWithEnchantmentsRecipe>> PRINTING_TABLE_CLONING_WITH_ENCHANTMENTS =
            BCRegistries.RECIPE_SERIALIZERS.register("printing_table_cloning_with_enchantments", serializer(PrintingTableCloningWithEnchantmentsRecipe.CODEC, PrintingTableCloningWithEnchantmentsRecipe.STREAM_CODEC));
    Supplier<RecipeSerializer<PrintingTableMergingRecipe>> PRINTING_TABLE_MERGING =
            BCRegistries.RECIPE_SERIALIZERS.register("printing_table_merging", serializer(PrintingTableMergingRecipe.CODEC, PrintingTableMergingRecipe.STREAM_CODEC));

    Supplier<LootNumberProviderType> ENCHANTMENT_LEVELS_NUMBER_PROVIDER =
            BCRegistries.NUMBER_PROVIDERS.register("enchantment_levels", () -> new LootNumberProviderType(lootSerializer(EnchantmentLevelsNumberProvider.CODEC)));

    /**
     * Returns a {@link Supplier} for a {@link RecipeSerializer} created using the given {@link MapCodec} and {@link StreamCodec}.
     * 1.20.1's recipe serializers read JSON and the network buffer themselves and hand every recipe its id, so the codecs are wrapped and the decoded recipe gets its id through {@link PrintingTableRecipe#setId(ResourceLocation)}.
     *
     * @param codec       The {@link MapCodec} to use.
     * @param streamCodec The {@link StreamCodec} to use.
     * @param <T>         The generic type of the {@link RecipeSerializer}.
     * @return A {@link Supplier} for a {@link RecipeSerializer}.
     */
    // API-DIFF AD-R3 vanished: codec() {
    // API-DIFF AD-R3 vanished: streamCodec() {
    // API-DIFF AD-R3: 1.20.1 recipe serializers are Gson/buffer based and the recipe takes its id from them
    static <T extends PrintingTableRecipe> Supplier<RecipeSerializer<T>> serializer(MapCodec<T> codec, StreamCodec<RegistryFriendlyByteBuf, T> streamCodec) {
        return () -> new RecipeSerializer<>() {
            @Override
            public T fromJson(ResourceLocation id, JsonObject json) { // API-DIFF AD-R3: 1.20.1 recipe serializers are Gson based
                return withId(id, codec.codec().parse(JsonOps.INSTANCE, json).getOrThrow(false, message -> {
                    throw new JsonParseException(message);
                }));
            }

            @Override
            public T fromNetwork(ResourceLocation id, FriendlyByteBuf buf) { // API-DIFF AD-R3: 1.20.1 recipe serializers read the buffer themselves
                return withId(id, streamCodec.decode(new RegistryFriendlyByteBuf(buf, RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY))));
            }

            @Override
            public void toNetwork(FriendlyByteBuf buf, T recipe) { // API-DIFF AD-R3: 1.20.1 recipe serializers write the buffer themselves
                streamCodec.encode(new RegistryFriendlyByteBuf(buf, RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY)), recipe);
            }
        };
    }

    /**
     * Adapts a {@link MapCodec} to the Gson based serializer that 1.20.1's {@link LootNumberProviderType} takes.
     * The type key is written by the loot Gson adapter itself, so only the codec's own keys are copied.
     *
     * @param codec The {@link MapCodec} of the number provider.
     * @param <T>   The type of the number provider.
     * @return A {@link Serializer} for the number provider.
     */
    // API-DIFF AD-R3: 1.20.1 loot number providers are serialized by Gson serializers, not codecs
    static <T extends NumberProvider> Serializer<T> lootSerializer(MapCodec<T> codec) {
        return new Serializer<>() {
            @Override
            public void serialize(JsonObject json, T value, JsonSerializationContext context) {
                JsonElement encoded = codec.codec().encodeStart(JsonOps.INSTANCE, value).getOrThrow(false, message -> {
                    throw new JsonParseException(message);
                });
                encoded.getAsJsonObject().entrySet().forEach(entry -> json.add(entry.getKey(), entry.getValue()));
            }

            @Override
            public T deserialize(JsonObject json, JsonDeserializationContext context) {
                return codec.codec().parse(JsonOps.INSTANCE, json).getOrThrow(false, message -> {
                    throw new JsonParseException(message);
                });
            }
        };
    }

    private static <T extends PrintingTableRecipe> T withId(ResourceLocation id, T recipe) {
        recipe.setId(id);
        return recipe;
    }

    /**
     * Empty method, called by {@link BCRegistries#init(net.minecraftforge.eventbus.api.IEventBus)} to classload this class.
     */
    static void init() {
    }
}
