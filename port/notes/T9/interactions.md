# T9 interaction table (1.21.1 useItemOn / useWithoutItem merged into one 1.20.1 Block#use)

One row per upstream `return` branch. Merge rule (1.21.1 ServerPlayerGameMode): `useItemOn` runs for either hand unless the player sneaks with an item;
if it returns PASS_TO_DEFAULT_BLOCK_INTERACTION and the hand is the main hand, `useWithoutItem` runs next. In 1.20.1 `use` runs per hand
(unless sneaking with an item), so the old two-step fall-through becomes `super.use(...)`, and the main-hand-only rule becomes an explicit hand check
(port-only branch, no upstream row: `BCEntityBlock.java:59` and `BCFacingEntityBlock.java:59`: off-hand returns PASS, so the menu opens once, from the main hand).
Result mapping: ItemInteractionResult.CONSUME / SUCCESS become InteractionResult.CONSUME / SUCCESS; PASS_TO_DEFAULT_BLOCK_INTERACTION becomes the fall-through to the super.use branch.

| Branch | Upstream branch | 1.20.1 branch |
|---|---|---|
| BCEntityBlock.useWithoutItem#1 | sneak: secondary use active returns PASS | BCEntityBlock.java:60 |
| BCEntityBlock.useWithoutItem#2 | open the block entity menu, SUCCESS | BCEntityBlock.java:62 |
| BCFacingEntityBlock.useWithoutItem#1 | sneak: secondary use active returns PASS | BCFacingEntityBlock.java:60 |
| BCFacingEntityBlock.useWithoutItem#2 | open the block entity menu, SUCCESS | BCFacingEntityBlock.java:62 |
| BCFacingInteractibleBlock.useItemOn#1 | sneak: secondary use active returns PASS_TO_DEFAULT (then useWithoutItem sneaks to PASS) so the result is PASS | BCFacingInteractibleBlock.java:36 |
| BCFacingInteractibleBlock.useItemOn#2 | face not accessible: pass to the default (menu) | BCFacingInteractibleBlock.java:38 |
| BCFacingInteractibleBlock.useItemOn#3 | locked and the player cannot unlock: CONSUME | BCFacingInteractibleBlock.java:44 |
| BCFacingInteractibleBlock.useItemOn#4 | item check passed (empty hand or placeable): swap the slot item, SUCCESS | BCFacingInteractibleBlock.java:49 |
| BCFacingInteractibleBlock.useItemOn#5 | no slot, no block entity or item refused: pass to the default (menu) | BCFacingInteractibleBlock.java:53 |
