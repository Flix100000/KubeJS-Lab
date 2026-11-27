package net.bananemdnsa.kjseditor.dump;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ValueKindsTest {
    @Test
    void namesWhatAStringStandsFor() {
        assertEquals("item", ValueKinds.of("net.minecraft.world.item.ItemStack"));
        assertEquals("ingredient", ValueKinds.of("net.minecraft.world.item.crafting.Ingredient"));
        assertEquals("fluid", ValueKinds.of("net.neoforged.neoforge.fluids.FluidStack"));
        assertEquals("id", ValueKinds.of("net.minecraft.resources.ResourceLocation"));
        assertNull(ValueKinds.of("java.lang.String"));
    }
}
