package net.bananemdnsa.kjseditor.web;

import net.bananemdnsa.kjseditor.EditorConfig;
import net.bananemdnsa.kjseditor.KjsEditor;
import net.bananemdnsa.kjseditor.net.ServerTunnel;
import net.minecraft.server.MinecraftServer;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.Set;
import java.util.concurrent.CompletableFuture;

/**
 * The optional web server a dedicated server runs itself (see {@link EditorConfig}). It calls the
 * editor API directly, without a player's game in between, so it also works for admins who are
 * not online. Off unless configured.
 */
public final class DirectWeb {
    private static EditorHttpServer http;
    private static String base;

    private DirectWeb() {
    }

    public static synchronized void start(MinecraftServer server) {
        stop();
        if (!server.isDedicatedServer() || !EditorConfig.DIRECT_ENABLED.get()) {
            return;
        }
        String bind = EditorConfig.DIRECT_BIND.get();
        int port = EditorConfig.DIRECT_PORT.get();
        String publicUrl = EditorConfig.DIRECT_PUBLIC_URL.get().trim();
        try {
            Set<String> hosts = publicUrl.isEmpty() ? Set.of() : EditorHttpServer.hostsOf(publicUrl);
            http = new EditorHttpServer(new InetSocketAddress(InetAddress.getByName(bind), port), hosts, (request, who) -> {
                EditorApi api = ServerTunnel.api();
                return CompletableFuture.completedFuture(api == null
                        ? ApiResponse.text(503, "The server is shutting down")
                        // Runs on the web thread: the API hands what needs the server thread over itself.
                        : api.handle(request, who, false));
            }, new JarTextures());
            // A browser cannot open "every address"; on this machine localhost reaches it.
            String host = InetAddress.getByName(bind).isAnyLocalAddress() ? "localhost" : bind;
            base = publicUrl.isEmpty() ? "http://" + host + ":" + port : stripSlash(publicUrl);
            KjsEditor.LOGGER.info("KubeJS Editor direct web port is open; get a link with /kjseditor web");
        } catch (IOException | IllegalArgumentException e) {
            KjsEditor.LOGGER.error("Could not open the KubeJS Editor direct web port on {}:{}", bind, port, e);
            http = null;
        }
    }

    public static synchronized void stop() {
        if (http != null) {
            http.stop();
            http = null;
            base = null;
        }
    }

    /** A link with a fresh token for this identity, or null if the direct web port is off. */
    public static synchronized String link(EditorHttpServer.Identity who) {
        return http == null ? null : EditorHttpServer.link(base, http.issueToken(who));
    }

    private static String stripSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
