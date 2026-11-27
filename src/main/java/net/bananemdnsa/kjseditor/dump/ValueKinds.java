package net.bananemdnsa.kjseditor.dump;

import java.util.Map;

/**
 * What a plain string means when a script passes it where KubeJS expects one of these types. Rhino
 * only knows that a type can be wrapped, not what the string should name, so the common ones are
 * listed here; the editor's pickers use this to offer items, fluids, blocks and so on.
 */
public final class ValueKinds {
    private static final Map<String, String> KINDS = Map.ofEntries(
            Map.entry("net.minecraft.world.item.ItemStack", "item"),
            Map.entry("net.minecraft.world.item.Item", "item"),
            Map.entry("net.minecraft.world.level.ItemLike", "item"),
            Map.entry("net.minecraft.world.item.crafting.Ingredient", "ingredient"),
            Map.entry("net.neoforged.neoforge.common.crafting.SizedIngredient", "ingredient"),
            Map.entry("net.neoforged.neoforge.fluids.FluidStack", "fluid"),
            Map.entry("net.neoforged.neoforge.fluids.crafting.FluidIngredient", "fluid"),
            Map.entry("net.neoforged.neoforge.fluids.crafting.SizedFluidIngredient", "fluid"),
            Map.entry("net.minecraft.world.level.material.Fluid", "fluid"),
            Map.entry("net.minecraft.world.level.block.Block", "block"),
            Map.entry("net.minecraft.world.level.block.state.BlockState", "block"),
            Map.entry("net.minecraft.world.entity.EntityType", "entity"),
            Map.entry("net.minecraft.resources.ResourceLocation", "id"),
            Map.entry("net.minecraft.resources.ResourceKey", "id"),
            Map.entry("net.minecraft.tags.TagKey", "tag"),
            Map.entry("net.minecraft.network.chat.Component", "text"),
            Map.entry("net.minecraft.network.chat.MutableComponent", "text"),
            Map.entry("dev.latvian.mods.kubejs.item.ItemPredicate", "ingredient"),
            Map.entry("dev.latvian.mods.kubejs.block.state.BlockStatePredicate", "block"),
            Map.entry("dev.latvian.mods.kubejs.util.KubeResourceLocation", "id"),
            Map.entry("net.minecraft.core.component.DataComponentType", "id"),
            Map.entry("net.minecraft.core.particles.ParticleOptions", "id"),
            Map.entry("dev.latvian.mods.kubejs.color.KubeColor", "color"),
            Map.entry("net.minecraft.network.chat.TextColor", "color"),
            Map.entry("dev.latvian.mods.kubejs.util.TickDuration", "duration"));

    private ValueKinds() {
    }

    /**
     * @return item, ingredient (an item, {@code #tag} or {@code @mod}), fluid, block, entity, id,
     *         tag, text, color (a name or {@code #rrggbb}) or duration (e.g. {@code 10s}); null if
     *         the string has no known meaning for this type
     */
    public static String of(String className) {
        return KINDS.get(className);
    }
}
