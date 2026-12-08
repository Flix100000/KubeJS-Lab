package net.bananemdnsa.kjslab.client;

import net.bananemdnsa.kjslab.KjsLab;
import net.bananemdnsa.kjslab.web.EditorHttpServer;
import net.minecraft.ChatFormatting;
import net.minecraft.Util;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.HoverEvent;
import net.neoforged.neoforge.client.event.ClientPlayerNetworkEvent;
import net.neoforged.neoforge.common.NeoForge;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Set;

/**
 * Runs the local web server while the player is on a server and asked for the editor. Only ever
 * loaded in a game client.
 */
public final class ClientEditor {
    private static EditorHttpServer web;
    private static String link;

    private ClientEditor() {
    }

    /** Called from the mod's constructor in a game client. */
    public static void init() {
        // The link only makes sense for the server it was asked on; a new server needs a new one.
        NeoForge.EVENT_BUS.addListener((ClientPlayerNetworkEvent.LoggingOut event) -> stop());
    }

    /**
     * Main thread, when the server answered /kjslab. Shows the link in chat; with a route (from
     * {@code /kjslab here} or the inspector key) opens the browser on that page right away.
     */
    public static synchronized void open(String route) {
        Minecraft minecraft = Minecraft.getInstance();
        try {
            if (web == null) {
                // Loopback only: the browser runs on this machine. Port 0 picks a free one. IPv4 on
                // purpose, since Minecraft makes Java prefer IPv6 and the link names 127.0.0.1.
                web = new EditorHttpServer(new InetSocketAddress(InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), 0),
                        Set.of(), (request, who) -> ClientTunnel.send(request), new IconRenderer());
                // The server tells who asks from the connection; this token only guards the local port.
                link = EditorHttpServer.link("http://127.0.0.1:" + web.port(),
                        web.issueToken(new EditorHttpServer.Identity(null, "local")));
            }
        } catch (IOException e) {
            KjsLab.LOGGER.error("Could not start the editor web server", e);
            minecraft.gui.getChat().addMessage(Component.translatable("kjslab.command.failed", e.getMessage())
                    .withStyle(ChatFormatting.RED));
            return;
        }
        String url = link;
        if (route != null && !route.isEmpty()) {
            // The page to land on rides along with the token; the editor takes both from the address.
            String target = url + "&go=" + URLEncoder.encode(route, StandardCharsets.UTF_8);
            Util.getPlatform().openUri(target);
            Component again = Component.translatable("kjslab.command.open.link").withStyle(style -> style
                    .withColor(ChatFormatting.AQUA)
                    .withUnderlined(true)
                    .withClickEvent(new ClickEvent(ClickEvent.Action.OPEN_URL, target))
                    .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT,
                            Component.translatable("kjslab.command.open.hover"))));
            minecraft.gui.getChat().addMessage(Component.translatable("kjslab.here.opened", again));
            return;
        }
        if (!net.neoforged.fml.loading.FMLEnvironment.production) {
            // Dev client only: lets automated tests reach the editor without clicking the chat link.
            KjsLab.LOGGER.info("Editor link (dev only): {}", url);
        }
        Component button = Component.translatable("kjslab.command.open.link").withStyle(style -> style
                .withColor(ChatFormatting.AQUA)
                .withUnderlined(true)
                .withClickEvent(new ClickEvent(ClickEvent.Action.OPEN_URL, url))
                .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT,
                        Component.translatable("kjslab.command.open.hover"))));
        // Shown only here, never sent anywhere: the link carries the token.
        minecraft.gui.getChat().addMessage(Component.translatable("kjslab.command.open", button));
    }

    public static synchronized void stop() {
        if (web != null) {
            web.stop();
            web = null;
            link = null;
        }
        ClientTunnel.reset();
    }
}
