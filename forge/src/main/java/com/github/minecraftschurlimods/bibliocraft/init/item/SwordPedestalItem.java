package com.github.minecraftschurlimods.bibliocraft.init.item;

import net.minecraft.ChatFormatting;
import net.minecraft.network.chat.Component;
import net.minecraftforge.event.entity.player.ItemTooltipEvent;
import org.jetbrains.annotations.ApiStatus;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.DyeColor;
import net.minecraft.world.item.DyeableLeatherItem;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.Block;

import java.util.List;

/**
 * API-DIFF AD-C2: the 1.21 default {@code DYED_COLOR} item component is carried by this item's {@link DyeableLeatherItem} behavior on 1.20.1.
 * An undyed stack is the default (green) colour and carries no colour tag, like a 1.21 stack whose component equals the default.
 */
public class SwordPedestalItem extends BlockItem implements DyeableLeatherItem {
    /**
     * The default colour with its opaque alpha byte, {@code 0xFF5E7C16}, like 1.21.1's {@code SwordPedestalBlock.DEFAULT_COLOR} (ruling R6-3). The name is kept for the other tasks that read it.
     * An undyed stack carries no colour tag and reads this value; colours are compared exactly, alpha byte included, never masked.
     */
    public static final int DEFAULT_RGB = argb(DyeColor.GREEN);

    public SwordPedestalItem(Block block, Properties properties) {
        super(block, properties);
    }

    /**
     * The one conversion from a dye colour to an RGB int, shared by every place that builds or matches a pedestal stack.
     * API-DIFF AD-G10: 1.20.1 keeps the colour only as three floats; each channel is rounded back to its 0-255 value.
     */
    public static int rgb(DyeColor color) {
        float[] diffuse = color.getTextureDiffuseColors();
        return Math.round(diffuse[0] * 255F) << 16 | Math.round(diffuse[1] * 255F) << 8 | Math.round(diffuse[2] * 255F);
    }

    /**
     * {@link #rgb(DyeColor)} with the opaque alpha byte 1.21.1 dye colours carry, for stacks Bibliocraft makes itself (ruling R6-2).
     */
    public static int argb(DyeColor color) {
        return 0xFF000000 | rgb(color);
    }

    /**
     * The text of the advanced tooltip's colour line for an undyed pedestal. 1.21.1 dye colours carry an opaque alpha byte, so the line reads
     * {@code #FF5E7C16} there (ruling R5-37). A dyed pedestal keeps the alpha byte of its stored colour: vanilla prints {@code #%06X} of the int, so pedestals Bibliocraft makes (stored with {@link #argb(DyeColor)}) read {@code #FFRRGGBB} and grid-dyed ones {@code #RRGGBB}, as on 1.21.1 (ruling R6-2).
     *
     * @param rgb A colour int; its alpha byte is forced opaque.
     * @return The colour as {@code #AARRGGBB} with an opaque alpha.
     */
    public static String colorText(int rgb) {
        return String.format(java.util.Locale.ROOT, "#%08X", 0xFF000000 | rgb);
    }

    @Override
    public boolean hasCustomColor(ItemStack stack) {
        return true;
    }

    @Override
    public int getColor(ItemStack stack) {
        var display = stack.getTagElement(TAG_DISPLAY);
        return display != null && display.contains(TAG_COLOR, 99) ? display.getInt(TAG_COLOR) : DEFAULT_RGB;
    }

    /**
     * 1.21.1 shows the colour line for every pedestal, because the default {@code DYED_COLOR} component is always present. 1.20.1's vanilla code prints that line only for a stack with a colour tag,
     * after the enchantment lines and before the lore (ruling R6-6), and hides it with the DYE hide flag only. This handler adds it for an undyed pedestal at the same place:
     * before the lore lines and the advanced extras (item id and tag count). The listener runs first (HIGHEST), so the position is counted from the end of the vanilla lines.
     * Accepted difference: a stack edited by command or NBT that also has attribute modifiers, Unbreakable, CanDestroy or CanPlaceOn lines (vanilla puts those after the lore), or a lore entry that fails to parse,
     * gets the line a few lines too early. A pedestal cannot get any of them in survival. The handler is safe on a server and does nothing useful there.
     */
    @ApiStatus.Internal
    public static void onTooltip(ItemTooltipEvent event) {
        ItemStack stack = event.getItemStack();
        if (!(stack.getItem() instanceof SwordPedestalItem)) return;
        var display = stack.getTagElement(TAG_DISPLAY);
        if (display != null && display.contains(TAG_COLOR, 99)) return; // vanilla prints its own line for a dyed stack
        if (stack.hasTag() && (stack.getTag().getInt("HideFlags") & ItemStack.TooltipPart.DYE.getMask()) != 0) return;
        List<Component> tooltip = event.getToolTip();
        boolean advanced = event.getFlags().isAdvanced();
        int lore = display != null ? display.getList("Lore", 8).size() : 0;
        int trailing = lore + (advanced ? 1 + (stack.hasTag() ? 1 : 0) : 0);
        int index = Math.min(tooltip.size(), Math.max(1, tooltip.size() - trailing));
        tooltip.add(index, advanced
                ? Component.translatable("item.color", colorText(DEFAULT_RGB)).withStyle(ChatFormatting.GRAY)
                : Component.translatable("item.dyed").withStyle(ChatFormatting.GRAY, ChatFormatting.ITALIC));
    }
}
