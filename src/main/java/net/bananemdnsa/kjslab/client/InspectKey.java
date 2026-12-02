package net.bananemdnsa.kjslab.client;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.client.event.ClientTickEvent;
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
        NeoForge.EVENT_BUS.addListener((ClientTickEvent.Post event) -> {
            while (MAPPING.consumeClick()) {
                Minecraft minecraft = Minecraft.getInstance();
                if (minecraft.player != null && minecraft.player.connection != null) {
                    minecraft.player.connection.sendCommand(Screen.hasShiftDown() ? "kjslab here look" : "kjslab here");
                }
            }
        });
    }
}
