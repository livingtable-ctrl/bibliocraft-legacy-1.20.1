# Import and constant rewrite script (T2)

Rewrites three codemod rules in Java sources. A dry run by default: it prints a unified diff and changes nothing until `--apply`.

| Rule | What it does |
|---|---|
| K1 | A 1.21 import Seam Kit stands in for is rewritten in place to the Seam Kit class of the same simple name (`StreamCodec`, `ByteBufCodecs`, `RegistryFriendlyByteBuf`, `CustomPacketPayload`, `IPayloadContext`, `PacketDistributor`, `DataComponents`, the value classes, ...). Static imports follow; a wildcard import that may hide a mapped class is reported. |
| K3 | `ItemStack.STREAM_CODEC`, `ItemStack.OPTIONAL_STREAM_CODEC`, `BlockPos.STREAM_CODEC`, `GlobalPos.STREAM_CODEC`, `ComponentSerialization.STREAM_CODEC`, `Style.Serializer.TRUSTED_STREAM_CODEC`, `Style.Serializer.CODEC`, `Ingredient.CONTENTS_STREAM_CODEC` become the `SeamCodecs` constants (or, for the last, the `StreamCodec.of(toNetwork, fromNetwork)` form the Seam Kit API-shape copy uses). The `SeamCodecs` import is added. Other `X.STREAM_CODEC` of a vanilla class is reported. |
| K4 | `ResourceLocation.fromNamespaceAndPath/parse/withDefaultNamespace` become `Ids.of/parse/withDefaultNamespace`; the `Ids` import is added. `tryBuild` is reported. |

It is not K2 (`stack.get(T)`), K7 (payload registration) or K8 (implicit components). Seen in code, `RegisterPayloadHandlersEvent`, `DataComponentMap` and `DataComponentPatch` are reported for a person.

Safety: only code is touched (comments, strings and text blocks are masked); a constant is rewritten only when the file imports the vanilla class it names; line endings and a leading BOM are kept; a second `--apply` changes nothing; every write goes through a temp file and a rename.

```
node tools/port-helper/rewrite/rewrite.mjs <file-or-dir...> [--apply] [--check]
node tools/port-helper/rewrite/rewrite.mjs --golden ../../../seamkit/common/src/apishape      # G1
node tools/port-helper/rewrite/rewrite.mjs --check-table libs/seamkit-common-0.1.0+1.20.1.jar  # G2
node tools/port-helper/rewrite/rewrite.mjs --gen-table libs/seamkit-common-0.1.0+1.20.1.jar --write
node tools/port-helper/rewrite/rewrite.mjs --control                                            # G3
node tools/port-helper/rewrite/rewrite.mjs --selftest --golden ../../../seamkit/common/src/apishape
```

`mapping-table.json` is generated from the class list of the `seamkit-common` jar (`--gen-table`); `--check-table` regenerates it and refuses a stale or hand-edited table, a target that is not a public class, and a K1 class of `port/API-DELTA.md` that is missing.

The golden test rewrites the upstream originals (git 52b2346, found through each copy's header) and compares with the Seam Kit API-shape copies: the Seam Kit import lines (equal for a full copy; for an excerpt, equal on the names its kept code uses) and the K3/K4 lines (those marked `API-DIFF`, and any line holding `SeamCodecs.`, `Ids.` or `Ingredient::fromNetwork`). The import lines of K2 (`Components`), K8 (`SeamImplicitComponents`) and K7 (`Payloads`) are left out of the comparison, since those rules belong to other tasks. The 11 support stubs of the directory are not copies and are skipped.
