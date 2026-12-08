package net.bananemdnsa.kjslab.client;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.bananemdnsa.kjslab.client.jei.JeiHover;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.inventory.Slot;
import dev.architectury.event.EventResult;
import dev.architectury.event.events.client.ClientScreenInputEvent;
import dev.architectury.event.events.client.ClientTickEvent;
import dev.architectury.platform.Platform;
import dev.architectury.registry.client.keymappings.KeyMappingRegistry;
import org.lwjgl.glfw.GLFW;

/**
 * The inspector key: opens the editor on what the player holds, or on what they look at while
 * holding Shift. The work is done by {@code /kjslab here}, so the server checks the permissions.
 * Only ever loaded in a game client.
 */
public final class InspectKey {
    public static final KeyMapping MAPPING = new KeyMapping("key.kjslab.inspect",
            InputConstants.Type.KEYSYM, GLFW.GLFW_KEY_I, "key.categories.kjslab");

    private InspectKey() {
    }

    public static void init() {
        KeyMappingRegistry.register(MAPPING);
        // In a menu or JEI the key works over the item under the mouse.
        ClientScreenInputEvent.KEY_PRESSED_PRE.register((minecraft, screen, keyCode, scanCode, modifiers) -> {
            if (!MAPPING.matches(keyCode, scanCode) || typing(screen)) {
                return EventResult.pass();
            }
            ResourceLocation hovered = hovered(screen);
            if (hovered != null && minecraft.player != null && minecraft.player.connection != null) {
                send(minecraft, "kjslab inspect " + hovered);
                return EventResult.interruptTrue();
            }
            return EventResult.pass();
        });
        ClientTickEvent.CLIENT_POST.register(minecraft -> {
            while (MAPPING.consumeClick()) {
                if (minecraft.player != null && minecraft.player.connection != null) {
                    send(minecraft, Screen.hasShiftDown() ? "kjslab here look" : "kjslab here");
                }
            }
        });
    }

    /**
     * The server only tells a player about the commands they may use: without {@code /kjslab}
     * (no rights, or the mod is missing there) a short note beats the raw "unknown command".
     */
    private static void send(Minecraft minecraft, String command) {
        if (minecraft.player.connection.getCommands().getRoot().getChild("kjslab") == null) {
            minecraft.player.displayClientMessage(Component.translatable("kjslab.key.noAccess"), true);
            return;
        }
        minecraft.player.connection.sendCommand(command);
    }

    private static boolean typing(Screen screen) {
        return screen.getFocused() instanceof EditBox || (Platform.isModLoaded("jei") && JeiHover.typing());
    }

    /** The item under the mouse: a slot of an open menu, or an ingredient in JEI. */
    private static ResourceLocation hovered(Screen screen) {
        if (screen instanceof AbstractContainerScreen<?> container) {
            Slot slot = container.hoveredSlot;
            if (slot != null && slot.hasItem()) {
                return BuiltInRegistries.ITEM.getKey(slot.getItem().getItem());
            }
        }
        return Platform.isModLoaded("jei") ? JeiHover.item() : null;
    }
}
