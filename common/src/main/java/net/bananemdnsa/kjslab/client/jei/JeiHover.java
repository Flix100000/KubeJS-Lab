package net.bananemdnsa.kjslab.client.jei;

import mezz.jei.api.constants.VanillaTypes;
import mezz.jei.api.runtime.IJeiRuntime;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.item.ItemStack;

/** What JEI shows under the mouse. Call only when JEI is loaded. */
public final class JeiHover {
    private JeiHover() {
    }

    /** The item under the mouse in JEI's list, bookmarks or recipe pages, or null. */
    public static ResourceLocation item() {
        IJeiRuntime runtime = LabJeiPlugin.runtime;
        if (runtime == null) {
            return null;
        }
        try {
            // JEI 15 for 1.20.1 has its overlays on the runtime itself.
            IJeiRuntime gui = runtime;
            ItemStack stack = gui.getIngredientListOverlay().getIngredientUnderMouse(VanillaTypes.ITEM_STACK);
            if (stack == null || stack.isEmpty()) {
                stack = gui.getBookmarkOverlay().getIngredientUnderMouse(VanillaTypes.ITEM_STACK);
            }
            if (stack == null || stack.isEmpty()) {
                stack = gui.getRecipesGui().getIngredientUnderMouse(VanillaTypes.ITEM_STACK).orElse(ItemStack.EMPTY);
            }
            return stack == null || stack.isEmpty() ? null : BuiltInRegistries.ITEM.getKey(stack.getItem());
        } catch (RuntimeException e) {
            // JEI not ready (no screen yet): nothing is hovered.
            return null;
        }
    }

    /** Whether a JEI text field has the keyboard, so a typed letter is not taken for the key. */
    public static boolean typing() {
        IJeiRuntime runtime = LabJeiPlugin.runtime;
        if (runtime == null) {
            return false;
        }
        try {
            // JEI 15 for 1.20.1 has its overlays on the runtime itself.
            IJeiRuntime gui = runtime;
            return gui.getIngredientListOverlay().hasKeyboardFocus();
        } catch (RuntimeException e) {
            return false;
        }
    }
}
