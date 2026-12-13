// The rule data of the rewrite script. Seam Kit's package of each class is NOT written here: it comes from the generated mapping-table.json
// (`rewrite.mjs --gen-table <jar>`), which is built from the jar's class list. Only the 1.21 side is stated here.

// K1: 1.21 classes Seam Kit stands in for under the same simple name. Value-class packages are 1.21.1 / NeoForge 21.1 (decompiled).
export const K1_SOURCES = [
  'net.minecraft.network.codec.StreamCodec',
  'net.minecraft.network.codec.ByteBufCodecs',
  'net.minecraft.network.codec.StreamDecoder',
  'net.minecraft.network.codec.StreamEncoder',
  'net.minecraft.network.codec.StreamMemberEncoder',
  'net.minecraft.network.RegistryFriendlyByteBuf',
  'net.minecraft.network.protocol.common.custom.CustomPacketPayload',
  'net.neoforged.neoforge.network.PacketDistributor',
  'net.neoforged.neoforge.network.handling.IPayloadContext',
  'net.neoforged.neoforge.network.handling.IPayloadHandler',
  'net.neoforged.neoforge.network.handling.DirectionalPayloadHandler',
  'net.neoforged.neoforge.network.registration.PayloadRegistrar',
  'net.minecraft.core.component.DataComponents',
  'net.minecraft.core.component.DataComponentType',
  'net.minecraft.world.item.component.BookContent',
  'net.minecraft.world.item.component.CustomData',
  'net.minecraft.world.item.component.DyedItemColor',
  'net.minecraft.world.item.component.ItemContainerContents',
  'net.minecraft.world.item.component.ItemLore',
  'net.minecraft.world.item.component.Unbreakable',
  'net.minecraft.world.item.component.WritableBookContent',
  'net.minecraft.world.item.component.WrittenBookContent',
  'net.minecraft.world.item.enchantment.ItemEnchantments',
  'net.minecraft.world.level.saveddata.maps.MapId',
  'net.minecraft.server.network.Filterable',
];

// Seam Kit helper classes the K3/K4 rewrites call (found by simple name in the jar, like the K1 classes).
export const HELPERS = ['SeamCodecs', 'Ids'];

// 1.21 names Seam Kit does not mirror one-to-one. Seen in a file, they are reported for a person (K7/K8 and the like), never rewritten.
export const MANUAL_NAMES = {
  RegisterPayloadHandlersEvent: 'K7: use Payloads.registrar(...) during mod construction',
  DataComponentMap: 'K8: raw component maps need a person',
  DataComponentPatch: 'K8: raw component patches need a person',
};

// K3: vanilla constants. `cls` is the simple-name pattern as written in code, `fq` the import that proves it is the vanilla class.
// `exprImports` lists helper/K1 simple names the replacement needs imported.
export const K3 = [
  { cls: 'ItemStack', re: 'ItemStack\\s*\\.\\s*STREAM_CODEC', fq: 'net.minecraft.world.item.ItemStack', to: 'SeamCodecs.ITEM_STACK', needs: ['SeamCodecs'] },
  { cls: 'ItemStack', re: 'ItemStack\\s*\\.\\s*OPTIONAL_STREAM_CODEC', fq: 'net.minecraft.world.item.ItemStack', to: 'SeamCodecs.OPTIONAL_ITEM_STACK', needs: ['SeamCodecs'] },
  { cls: 'BlockPos', re: 'BlockPos\\s*\\.\\s*STREAM_CODEC', fq: 'net.minecraft.core.BlockPos', to: 'SeamCodecs.BLOCK_POS', needs: ['SeamCodecs'] },
  { cls: 'GlobalPos', re: 'GlobalPos\\s*\\.\\s*STREAM_CODEC', fq: 'net.minecraft.core.GlobalPos', to: 'SeamCodecs.GLOBAL_POS', needs: ['SeamCodecs'] },
  { cls: 'ComponentSerialization', re: 'ComponentSerialization\\s*\\.\\s*STREAM_CODEC', fq: 'net.minecraft.network.chat.ComponentSerialization', to: 'SeamCodecs.COMPONENT', needs: ['SeamCodecs'], dropImportIfUnused: true },
  { cls: 'Style', re: 'Style\\s*\\.\\s*Serializer\\s*\\.\\s*TRUSTED_STREAM_CODEC', fq: 'net.minecraft.network.chat.Style', to: 'SeamCodecs.STYLE', needs: ['SeamCodecs'] },
  { cls: 'Style', re: 'Style\\s*\\.\\s*Serializer\\s*\\.\\s*CODEC', fq: 'net.minecraft.network.chat.Style', to: 'SeamCodecs.STYLE_CODEC', needs: ['SeamCodecs'] },
  // 1.21's Ingredient.CONTENTS_STREAM_CODEC is a StreamCodec<RegistryFriendlyByteBuf, Ingredient>; 1.20.1's Ingredient has toNetwork/fromNetwork.
  { cls: 'Ingredient', re: 'Ingredient\\s*\\.\\s*CONTENTS_STREAM_CODEC', fq: 'net.minecraft.world.item.crafting.Ingredient',
    to: 'StreamCodec.<RegistryFriendlyByteBuf, Ingredient>of((buf, ingredient) -> ingredient.toNetwork(buf), Ingredient::fromNetwork)', needs: ['StreamCodec', 'RegistryFriendlyByteBuf'] },
];

// Stream-codec constants of vanilla classes that have no Seam Kit counterpart: found in code, reported, never rewritten.
// (DataComponentType.STREAM_CODEC keeps its name on Seam Kit's own DataComponentType, so the K1 import covers it.)
export const K3_UNMAPPED_RE = /(?<![\w.])(ItemStack|BlockPos|GlobalPos|ComponentSerialization|ResourceLocation|UUIDUtil|Ingredient|FluidStack|Style\s*\.\s*Serializer|ResourceKey)\s*\.\s*(\w+_)?STREAM_CODEC\b/g;

// K4: ResourceLocation factories 1.20.1 lacks. `tryParse` exists on 1.20.1; `tryBuild` is reported for a person.
export const K4 = { fromNamespaceAndPath: 'of', parse: 'parse', withDefaultNamespace: 'withDefaultNamespace' };
export const K4_FQ = 'net.minecraft.resources.ResourceLocation';

// API-DELTA.md rows whose rule column holds K1 name the classes G2 checks against the table; these names are K7 and so not in the table.
export const K1_EXEMPT = new Set(['RegisterPayloadHandlersEvent']);
