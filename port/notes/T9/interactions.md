# T9 interaction table (1.21.1 useItemOn / useWithoutItem merged into 1.20.1 Block#use)

One row per upstream `return` branch. 1.21.1 (ServerPlayerGameMode) calls `useItemOn` for either hand unless the player sneaks with an item; when it returns
PASS_TO_DEFAULT_BLOCK_INTERACTION and the hand is the main hand, the most-derived `useWithoutItem` runs next. 1.20.1 has one `Block#use` per hand, so the base
classes BCEntityBlock and BCFacingEntityBlock own a final `use(state, level, pos, player, hand, hit)` that repeats the two phases in 1.21's order:
`use(stack, state, level, pos, player, hand, hit)` (first phase, 1.21's useItemOn; its PASS stands for PASS_TO_DEFAULT_BLOCK_INTERACTION), then, only for the
main hand (port-only branch, no upstream row: BCEntityBlock.java:65 and BCFacingEntityBlock.java:65, the off-hand returns PASS), `use(state, level, pos, player, hit)`
(second phase, 1.21's useWithoutItem). The two phases are overloads named `use`, so subclasses keep both upstream bodies line for line and the interaction gate
finds every branch in a `use(` method. Result mapping: ItemInteractionResult.CONSUME / SUCCESS become InteractionResult.CONSUME / SUCCESS.

| Branch | Upstream branch | 1.20.1 branch |
|---|---|---|
| BCEntityBlock.useWithoutItem#1 | sneak: secondary use active returns PASS | BCEntityBlock.java:82 |
| BCEntityBlock.useWithoutItem#2 | open the block entity menu, SUCCESS | BCEntityBlock.java:84 |
| BCFacingEntityBlock.useWithoutItem#1 | sneak: secondary use active returns PASS | BCFacingEntityBlock.java:82 |
| BCFacingEntityBlock.useWithoutItem#2 | open the block entity menu, SUCCESS | BCFacingEntityBlock.java:84 |
| BCFacingInteractibleBlock.useItemOn#1 | sneak: PASS_TO_DEFAULT, so the second phase runs (the subclass's own sneak handling, then the base sneak PASS) | BCFacingInteractibleBlock.java:35 |
| BCFacingInteractibleBlock.useItemOn#2 | face not accessible: pass to the default (second phase) | BCFacingInteractibleBlock.java:37 |
| BCFacingInteractibleBlock.useItemOn#3 | locked and the player cannot unlock: CONSUME | BCFacingInteractibleBlock.java:43 |
| BCFacingInteractibleBlock.useItemOn#4 | item check passed (empty hand or placeable): swap the slot item, SUCCESS | BCFacingInteractibleBlock.java:48 |
| BCFacingInteractibleBlock.useItemOn#5 | no slot, no block entity or item refused: pass to the default (second phase) | BCFacingInteractibleBlock.java:52 |
