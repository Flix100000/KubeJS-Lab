package net.bananemdnsa.kjseditor.client;

import net.bananemdnsa.kjseditor.KjsEditor;
import net.minecraft.ChatFormatting;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.HoverEvent;
import net.neoforged.neoforge.client.event.ClientPlayerNetworkEvent;
import net.neoforged.neoforge.common.NeoForge;

import java.io.IOException;

/**
 * Runs the local web server while the player is on a server and asked for the editor. Only ever
 * loaded in a game client.
 */
public final class ClientEditor {
    private static ClientWebServer web;

    private ClientEditor() {
    }

    /** Called from the mod's constructor in a game client. */
    public static void init() {
        // The link only makes sense for the server it was asked on; a new server needs a new one.
        NeoForge.EVENT_BUS.addListener((ClientPlayerNetworkEvent.LoggingOut event) -> stop());
    }

    /** Main thread, when the server answered /kjseditor. Shows the link in chat. */
    public static synchronized void open() {
        Minecraft minecraft = Minecraft.getInstance();
        try {
            if (web == null) {
                web = ClientWebServer.start();
            }
        } catch (IOException e) {
            KjsEditor.LOGGER.error("Could not start the editor web server", e);
            minecraft.gui.getChat().addMessage(Component.translatable("kjseditor.command.failed", e.getMessage())
                    .withStyle(ChatFormatting.RED));
            return;
        }
        String url = web.url();
        Component link = Component.translatable("kjseditor.command.open.link").withStyle(style -> style
                .withColor(ChatFormatting.AQUA)
                .withUnderlined(true)
                .withClickEvent(new ClickEvent(ClickEvent.Action.OPEN_URL, url))
                .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT,
                        Component.translatable("kjseditor.command.open.hover"))));
        // Shown only here, never sent anywhere: the link carries the token.
        minecraft.gui.getChat().addMessage(Component.translatable("kjseditor.command.open", link));
    }

    public static synchronized void stop() {
        if (web != null) {
            web.stop();
            web = null;
        }
        ClientTunnel.reset();
    }
}
