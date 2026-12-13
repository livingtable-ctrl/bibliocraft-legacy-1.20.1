// The silent-override signature table (T3). Each rule describes the 1.20.1 shapes that are LEGAL for a method name; any other declaration of that name
// (or, for names that exist only in 1.21, any declaration) compiles in 1.20.1 as a new method nothing calls when it lacks @Override, so it is flagged.
// A declaration is { name, ret, params } with simple type names (generics dropped, last segment of a dotted name kept, arrays as `[]`).
// legal: the accepted parameter lists (a rule may also give `ret`, the accepted return type). only121: the name does not exist in 1.20.1 at all.
const T = (...a) => a.join(',');
export const RULES = [
  { id: 'AD-S2', name: 'saveAdditional', legal: [T('CompoundTag')], note: '1.20.1: saveAdditional(CompoundTag)' },
  { id: 'AD-S2', name: 'loadAdditional', only121: true, note: '1.20.1 calls it load(CompoundTag)' },
  { id: 'AD-S3', name: 'getUpdateTag', legal: [''], note: '1.20.1: getUpdateTag()' },
  { id: 'AD-S3', name: 'handleUpdateTag', legal: [T('CompoundTag')], note: '1.20.1: handleUpdateTag(CompoundTag)' },
  { id: 'AD-S3', name: 'onDataPacket', legal: [T('Connection', 'ClientboundBlockEntityDataPacket')], note: '1.20.1: onDataPacket(Connection, ClientboundBlockEntityDataPacket)' },
  { id: 'AD-I1', name: 'useItemOn', only121: true, note: '1.20.1 has use(...) only' },
  { id: 'AD-I1', name: 'useWithoutItem', only121: true, note: '1.20.1 has use(...) only' },
  { id: 'AD-C5', name: 'applyImplicitComponents', legal: [T('ComponentReader')], note: 'Seam Kit: applyImplicitComponents(ComponentReader)' },
  { id: 'AD-C5', name: 'collectImplicitComponents', legal: [T('ComponentWriter')], note: 'Seam Kit: collectImplicitComponents(ComponentWriter)' },
  { id: 'AD-C5', name: 'removeComponentsFromTag', only121: true, note: 'no 1.20.1 equivalent' },
  { id: 'AD-O1', name: 'getCloneItemStack', legal: [T('BlockGetter', 'BlockPos', 'BlockState'), T('BlockState', 'HitResult', 'BlockGetter', 'BlockPos', 'Player')], note: '1.20.1: BlockGetter, not LevelReader' },
  { id: 'AD-O2', name: 'playerWillDestroy', ret: 'void', note: '1.20.1 returns void' },
  { id: 'AD-O3', name: 'appendHoverText', legal: [T('ItemStack', 'Level', 'List', 'TooltipFlag'), T('ItemStack', 'BlockGetter', 'List', 'TooltipFlag')], note: '1.20.1: (ItemStack, Level or BlockGetter, List, TooltipFlag)' },
  { id: 'AD-O4', name: 'getToolModifiedState', legal: [T('BlockState', 'UseOnContext', 'ToolAction', 'boolean')], note: '1.20.1: ToolAction, not ItemAbility' },
  { id: 'AD-O5', name: 'defineSynchedData', legal: [''], note: '1.20.1: no parameter' },
  { id: 'AD-O6', name: 'assemble', bad: ['Provider', 'RecipeInput', 'CraftingInput'], note: '1.20.1 takes a Container and a RegistryAccess' },
  { id: 'AD-O6', name: 'getResultItem', bad: ['Provider', 'RecipeInput', 'CraftingInput'], note: '1.20.1 takes a RegistryAccess' },
  { id: 'R5-10', name: 'getRemainingItems', bad: ['CraftingInput', 'RecipeInput'], note: '1.20.1: Recipe#getRemainingItems(CraftingContainer) is a default method; a 1.21 input type makes a never-called overload' },
  { id: 'AD-G3', name: 'renderBackground', legal: [T('GuiGraphics')], note: '1.20.1: renderBackground(GuiGraphics)' },
  { id: 'AD-G4', name: 'mouseScrolled', legal: [T('double', 'double', 'double')], note: '1.20.1: three doubles' },
  { id: 'AD-G8', name: 'getRenderBoundingBox', legal: [''], note: '1.20.1: BlockEntity#getRenderBoundingBox() without a parameter' },
];
// Accepted by design (the list a reviewer reads): a declaration the table would flag that is correct 1.20.1 code. A file is matched by the end of its path,
// the method by name and exact parameter list, so the same name elsewhere, or with the 1.21 provider parameter, is still flagged.
export const ACCEPTED = [
  { id: 'AD-S2', file: 'content/printingtable/PrintingTableTank.java', name: 'loadAdditional', params: 'CompoundTag', why: 'upstream PrintingTableTank implements IFluidHandler (not a block entity) and PrintingTableBlockEntity calls its loadAdditional(CompoundTag) directly: a plain helper method, not an override' },
];

// Any method, whatever its name, with one of these parameter types (AD-T2).
export const BAD_PARAM_ANY_NAME = [{ id: 'AD-T2', type: 'TooltipContext', note: 'TooltipContext does not exist in 1.20.1' }];

export function check(d) {
  const out = [];
  const plist = d.params.join(',');
  for (const r of RULES) {
    if (r.name !== d.name) continue;
    let bad = false;
    if (r.only121) bad = true;
    else if (r.bad) bad = d.params.some((p) => r.bad.includes(p));
    else if (r.ret) bad = d.ret !== r.ret;
    else bad = !r.legal.includes(plist);
    if (bad) out.push({ id: r.id, note: r.note });
  }
  for (const b of BAD_PARAM_ANY_NAME) if (d.params.includes(b.type)) out.push({ id: b.id, note: b.note });
  return out;
}
