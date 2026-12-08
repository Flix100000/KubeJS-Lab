package net.bananemdnsa.kjslab.client;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.neoforged.bus.api.IEventBus;
import net.bananemdnsa.kjslab.client.jei.JeiHover;
import net.minecraft.client.gui.components.EditBox;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.inventory.Slot;
import net.neoforged.fml.ModList;
import net.neoforged.neoforge.client.event.ClientTickEvent;
import net.neoforged.neoforge.client.event.ScreenEvent;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import net.neoforged.neoforge.client.settings.KeyConflictContext;
import net.neoforged.neoforge.common.NeoForge;
import org.lwjgl.glfw.GLFW;

/**
 * The inspector key: opens the editor on what the player holds, or on what they look at while
 * holding Shift. The work is done by {@code /kjslab here}, so the server checks the permissions.
 * Only ever loaded in a game client.
 */
public final class InspectKey {
    public static final KeyMapping MAPPING = new KeyMapping("key.kjslab.inspect", KeyConflictContext.IN_GAME,
            InputConstants.Type.KEYSYM, GLFW.GLFW_KEY_I, "key.categories.kjslab");

    private InspectKey() {
    }

    public static void init(IEventBus modBus) {
        modBus.addListener((RegisterKeyMappingsEvent event) -> event.register(MAPPING));
        // In a menu or JEI the key works over the item under the mouse.
        NeoForge.EVENT_BUS.addListener((ScreenEvent.KeyPressed.Pre event) -> {
            if (!MAPPING.matches(event.getKeyCode(), event.getScanCode()) || typing(event.getScreen())) {
                return;
            }
            ResourceLocation hovered = hovered(event.getScreen());
            Minecraft minecraft = Minecraft.getInstance();
            if (hovered != null && minecraft.player != null && minecraft.player.connection != null) {
                event.setCanceled(true);
                send(minecraft, "kjslab inspect " + hovered);
            }
        });
        NeoForge.EVENT_BUS.addListener((ClientTickEvent.Post event) -> {
            while (MAPPING.consumeClick()) {
                Minecraft minecraft = Minecraft.getInstance();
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
        return screen.getFocused() instanceof EditBox || (ModList.get().isLoaded("jei") && JeiHover.typing());
    }

    /** The item under the mouse: a slot of an open menu, or an ingredient in JEI. */
    private static ResourceLocation hovered(Screen screen) {
        if (screen instanceof AbstractContainerScreen<?> container) {
            Slot slot = container.getSlotUnderMouse();
            if (slot != null && slot.hasItem()) {
                return BuiltInRegistries.ITEM.getKey(slot.getItem().getItem());
            }
        }
        return ModList.get().isLoaded("jei") ? JeiHover.item() : null;
    }
}
