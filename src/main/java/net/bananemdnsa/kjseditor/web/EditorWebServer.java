package net.bananemdnsa.kjseditor.web;

import com.google.gson.Gson;
import com.google.gson.JsonParseException;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import net.bananemdnsa.kjseditor.EditorPermissions;
import net.bananemdnsa.kjseditor.KjsEditor;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.packs.repository.PackRepository;
import net.neoforged.fml.loading.FMLPaths;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The local HTTP server behind the browser UI. It listens on the loopback address only. Every API
 * call has to carry a token from a link {@code /kjseditor} handed to one player, and may only do
 * what that player's permissions allow at that moment.
 */
public final class EditorWebServer {
    private static final Gson GSON = new Gson();
    /** Carries a file's hash on reads and writes, so the next save can be checked against it. */
    private static final String HASH_HEADER = "X-File-Hash";
    private static final int MAX_HASH_PATHS = 500;

    /** How long the browser waits for a reload before it is told to look again later. */
    private static final long RELOAD_TIMEOUT_SECONDS = 120;

    /** How long a request waits for the server thread to look up permissions. */
    private static final long PERMISSION_TIMEOUT_SECONDS = 10;

    private static final class HashRequest {
        List<String> paths;
    }

    /** Who a token was handed to. */
    private record Session(UUID player, String name) {
    }

    /** The player behind a request and what they may do right now. */
    private record Caller(Session session, EditorPermissions.Access access) {
    }

    private static final InetAddress LOOPBACK = loopback();
    private static EditorWebServer instance;

    private final MinecraftServer server;
    private final HttpServer http;
    private final ExecutorService executor;
    /** Token to session. A token is 256 random bits, so looking one up by value leaks nothing useful. */
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    /** Each player's current token; a new link replaces the old one. */
    private final Map<UUID, String> tokens = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private final AuditLog audit;
    private final KubeJsFiles files;
    private final Path kubejs;
    /** When the last reload from the editor started; its server problems are the current ones. */
    private volatile long lastReload;

    private EditorWebServer(MinecraftServer server) throws IOException {
        this.server = server;
        Path gameDir = FMLPaths.GAMEDIR.get();
        Path own = gameDir.resolve(KjsEditor.MOD_ID);
        this.kubejs = gameDir.resolve("kubejs");
        this.files = new KubeJsFiles(kubejs, own.resolve("trash"), own.resolve("history"));
        this.audit = new AuditLog(own.resolve("audit.log"), Clock.systemDefaultZone());

        // Port 0 picks a free one; the link carries it, so nobody has to configure anything.
        // IPv4 on purpose: Minecraft makes Java prefer IPv6, so getLoopbackAddress() would bind
        // ::1 while the link points at 127.0.0.1.
        this.http = HttpServer.create(new InetSocketAddress(LOOPBACK, 0), 0);
        this.executor = Executors.newFixedThreadPool(4, runnable -> {
            Thread thread = new Thread(runnable, "KubeJS Editor web");
            thread.setDaemon(true);
            return thread;
        });
        http.setExecutor(executor);
        http.createContext("/api/", this::handleApi);
        http.createContext("/", this::handleStatic);
        http.start();
        KjsEditor.LOGGER.info("KubeJS Editor listening on {}", http.getAddress());
    }

    private static InetAddress loopback() {
        try {
            return InetAddress.getByAddress(new byte[] {127, 0, 0, 1});
        } catch (java.net.UnknownHostException e) {
            throw new IllegalStateException(e); // Only thrown for a malformed address length.
        }
    }

    /** Starts the server for this game session, or returns the one already running. */
    public static synchronized EditorWebServer start(MinecraftServer server) throws IOException {
        if (instance != null && instance.server != server) {
            stop();
        }
        if (instance == null) {
            instance = new EditorWebServer(server);
        }
        return instance;
    }

    public static synchronized void stop() {
        if (instance != null) {
            instance.http.stop(0);
            instance.executor.shutdownNow();
            instance = null;
        }
    }

    /**
     * A link for this player with a fresh token; their earlier link stops working. The token sits in
     * the fragment, which the browser never sends anywhere.
     */
    public String url(ServerPlayer player) {
        byte[] secret = new byte[32];
        random.nextBytes(secret);
        String token = HexFormat.of().formatHex(secret);
        Session session = new Session(player.getUUID(), player.getGameProfile().getName());
        String previous = tokens.put(session.player(), token);
        if (previous != null) {
            sessions.remove(previous);
        }
        sessions.put(token, session);
        audit.log(session.name(), session.player(), "open", "");
        return "http://127.0.0.1:" + port() + "/#token=" + token;
    }

    private int port() {
        return http.getAddress().getPort();
    }

    private void handleApi(HttpExchange exchange) throws IOException {
        try (exchange) {
            try {
                checkHost(exchange);
                route(exchange, caller(exchange));
            } catch (HttpError e) {
                send(exchange, e.status, "text/plain", e.getMessage().getBytes(StandardCharsets.UTF_8));
            } catch (IOException | RuntimeException e) {
                KjsEditor.LOGGER.error("KubeJS Editor request failed: {} {}",
                        exchange.getRequestMethod(), exchange.getRequestURI().getPath(), e);
                send(exchange, 500, "text/plain", String.valueOf(e.getMessage()).getBytes(StandardCharsets.UTF_8));
            }
        }
    }

    private void route(HttpExchange exchange, Caller caller) throws IOException {
        String method = exchange.getRequestMethod();
        String path = exchange.getRequestURI().getPath();

        switch (method + " " + path) {
            case "GET /api/me" -> {
                EditorPermissions.Access access = caller.access();
                sendJson(exchange, Map.of("name", caller.session().name(), "wiki", access.wiki(), "read", access.read(),
                        "write", access.write().stream().map(area -> area.id).toList(), "reload", access.reload()));
            }
            case "GET /api/files" -> {
                requireRead(caller);
                sendJson(exchange, Map.of("files", files.list()));
            }
            case "GET /api/file" -> {
                requireRead(caller);
                KubeJsFiles.FileContent content = files.readWithHash(query(exchange, "path"));
                exchange.getResponseHeaders().set(HASH_HEADER, content.hash());
                send(exchange, 200, "text/plain; charset=utf-8", content.text().getBytes(StandardCharsets.UTF_8));
            }
            case "PUT /api/file" -> {
                String file = query(exchange, "path");
                requireWrite(caller, file);
                String hash = files.write(file, readBody(exchange), optionalQuery(exchange, "expected"));
                log(caller, "write", file);
                exchange.getResponseHeaders().set(HASH_HEADER, hash);
                send(exchange, 204, null, new byte[0]);
            }
            case "POST /api/hashes" -> {
                requireRead(caller);
                HashRequest request;
                try {
                    request = GSON.fromJson(new String(readBody(exchange), StandardCharsets.UTF_8), HashRequest.class);
                } catch (JsonParseException e) {
                    throw new HttpError(400, "Invalid JSON");
                }
                if (request == null || request.paths == null || request.paths.size() > MAX_HASH_PATHS) {
                    throw new HttpError(400, "Expected up to " + MAX_HASH_PATHS + " paths");
                }
                sendJson(exchange, Map.of("hashes", files.hashes(request.paths)));
            }
            case "POST /api/file" -> {
                String file = query(exchange, "path");
                requireWrite(caller, file);
                files.createFile(file);
                log(caller, "create", file);
                send(exchange, 201, null, new byte[0]);
            }
            case "POST /api/folder" -> {
                String folder = query(exchange, "path");
                requireWrite(caller, folder);
                files.createFolder(folder);
                log(caller, "create", folder + "/");
                send(exchange, 201, null, new byte[0]);
            }
            case "POST /api/move" -> {
                String from = query(exchange, "from");
                String to = query(exchange, "to");
                requireWrite(caller, from);
                requireWrite(caller, to);
                files.move(from, to);
                log(caller, "move", from + " -> " + to);
                send(exchange, 204, null, new byte[0]);
            }
            case "DELETE /api/entry" -> {
                String entry = query(exchange, "path");
                requireWrite(caller, entry);
                files.delete(entry);
                log(caller, "delete", entry);
                send(exchange, 204, null, new byte[0]);
            }
            case "GET /api/history" -> {
                requireRead(caller);
                sendJson(exchange, Map.of("versions", files.versions(query(exchange, "path"))));
            }
            case "GET /api/history/version" -> {
                requireRead(caller);
                send(exchange, 200, "text/plain; charset=utf-8",
                        files.readVersion(query(exchange, "path"), query(exchange, "id")).getBytes(StandardCharsets.UTF_8));
            }
            case "GET /api/trash" -> {
                requireRead(caller);
                sendJson(exchange, Map.of("entries", files.listTrash()));
            }
            case "POST /api/trash/restore" -> {
                String id = query(exchange, "id");
                String to = optionalQuery(exchange, "to");
                requireWrite(caller, to == null || to.isBlank() ? files.trashEntry(id).path() : to);
                String restored = files.restoreFromTrash(id, to);
                log(caller, "restore", restored);
                sendJson(exchange, Map.of("path", restored));
            }
            case "POST /api/check" -> {
                requireRead(caller);
                String script = query(exchange, "path");
                String source = new String(readBody(exchange), StandardCharsets.UTF_8);
                List<ScriptCheck.Problem> problems = script.endsWith(".js") ? ScriptCheck.check(source, script) : List.of();
                sendJson(exchange, Map.of("problems", problems));
            }
            case "GET /api/problems" -> {
                requireRead(caller);
                sendJson(exchange, problems());
            }
            case "POST /api/reload" -> {
                if (!caller.access().reload()) {
                    deny(caller, EditorPermissions.RELOAD.getNodeName(), "reload");
                }
                log(caller, "reload", "");
                long started = System.currentTimeMillis();
                reloadAndWait();
                lastReload = started;
                sendJson(exchange, problems());
            }
            default -> throw new HttpError(404, "Unknown endpoint: " + method + " " + path);
        }
    }

    /** Finds the session behind the token and asks the server what its player may do now. */
    private Caller caller(HttpExchange exchange) throws IOException {
        String header = exchange.getRequestHeaders().getFirst("Authorization");
        Session session = header != null && header.startsWith("Bearer ") ? sessions.get(header.substring(7)) : null;
        if (session == null) {
            throw new HttpError(401, "Missing or wrong token");
        }
        EditorPermissions.Access access;
        try {
            // Permissions and the player list belong to the server thread.
            access = server.submit(() -> {
                ServerPlayer player = server.getPlayerList().getPlayer(session.player());
                return player == null ? null : EditorPermissions.of(player);
            }).get(PERMISSION_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            throw new HttpError(503, "The server is busy. Try again in a moment.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        } catch (ExecutionException e) {
            throw new IOException("Permission check failed: " + e.getCause().getMessage(), e.getCause());
        }
        if (access == null) {
            // The link belongs to someone who is no longer online; they get a new one on return.
            throw new HttpError(401, "The player this link was made for is offline");
        }
        Caller caller = new Caller(session, access);
        if (!access.any()) {
            deny(caller, EditorPermissions.FILES_READ.getNodeName(), "any access");
        }
        return caller;
    }

    private void requireRead(Caller caller) {
        if (!caller.access().read()) {
            deny(caller, EditorPermissions.FILES_READ.getNodeName(), "read");
        }
    }

    /** Writing needs the permission of the folder the path really ends up in. */
    private void requireWrite(Caller caller, String relative) throws IOException {
        Area area = files.area(relative);
        if (!caller.access().write().contains(area)) {
            deny(caller, EditorPermissions.writeNodeName(area), relative);
        }
    }

    private void deny(Caller caller, String node, String what) {
        log(caller, "denied", node + " " + what);
        throw new HttpError(403, "Missing permission " + node);
    }

    private void log(Caller caller, String action, String detail) {
        audit.log(caller.session().name(), caller.session().player(), action, detail);
    }

    private Map<String, Object> problems() {
        return Map.of("problems", ScriptProblems.collect(kubejs, lastReload), "reloadedAt", lastReload);
    }

    /**
     * Does what {@code /reload} does (pick up new data packs, reload all data and server scripts)
     * and waits until it is done, so the reply can carry the problems KubeJS found.
     */
    private void reloadAndWait() throws IOException {
        CompletableFuture<Void> done = CompletableFuture.supplyAsync(() -> {
            PackRepository packs = server.getPackRepository();
            packs.reload();
            List<String> selected = new ArrayList<>(packs.getSelectedIds());
            Collection<String> disabled = server.getWorldData().getDataConfiguration().dataPacks().getDisabled();
            for (String id : packs.getAvailableIds()) {
                if (!disabled.contains(id) && !selected.contains(id)) {
                    selected.add(id);
                }
            }
            return server.reloadResources(selected);
        }, server).thenCompose(reload -> reload);
        try {
            done.get(RELOAD_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            throw new HttpError(504, "The reload is taking long. Look at the problems again in a moment.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        } catch (ExecutionException e) {
            throw new IOException("Reload failed: " + e.getCause().getMessage(), e.getCause());
        }
    }

    private void handleStatic(HttpExchange exchange) throws IOException {
        try (exchange) {
            try {
                checkHost(exchange);
            } catch (HttpError e) {
                send(exchange, e.status, "text/plain", e.getMessage().getBytes(StandardCharsets.UTF_8));
                return;
            }
            String path = exchange.getRequestURI().getPath();
            if (path.equals("/")) {
                path = "/index.html";
            }
            InputStream in = path.contains("..") ? null : KjsEditor.class.getResourceAsStream("/kjseditor_web" + path);
            if (in == null) {
                send(exchange, 404, "text/plain", "Not found".getBytes(StandardCharsets.UTF_8));
                return;
            }
            try (in) {
                send(exchange, 200, contentType(path), in.readAllBytes());
            }
        }
    }

    /**
     * Refuses requests addressed to any other host name. Without it a web page could point a host
     * name of its own at 127.0.0.1 and talk to this server from the browser (DNS rebinding).
     */
    private void checkHost(HttpExchange exchange) {
        String host = exchange.getRequestHeaders().getFirst("Host");
        if (!("127.0.0.1:" + port()).equals(host) && !("localhost:" + port()).equals(host)) {
            throw new HttpError(403, "Wrong host");
        }
    }

    private static String query(HttpExchange exchange, String name) {
        String value = optionalQuery(exchange, name);
        if (value == null) {
            throw new HttpError(400, "Missing query parameter: " + name);
        }
        return value;
    }

    private static String optionalQuery(HttpExchange exchange, String name) {
        String raw = exchange.getRequestURI().getRawQuery();
        if (raw != null) {
            for (String pair : raw.split("&")) {
                int eq = pair.indexOf('=');
                if (eq > 0 && pair.substring(0, eq).equals(name)) {
                    return URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
                }
            }
        }
        return null;
    }

    private static byte[] readBody(HttpExchange exchange) throws IOException {
        byte[] body = exchange.getRequestBody().readNBytes(KubeJsFiles.MAX_FILE_BYTES + 1);
        if (body.length > KubeJsFiles.MAX_FILE_BYTES) {
            throw new HttpError(413, "File too large");
        }
        return body;
    }

    private static void sendJson(HttpExchange exchange, Object value) throws IOException {
        send(exchange, 200, "application/json; charset=utf-8", GSON.toJson(value).getBytes(StandardCharsets.UTF_8));
    }

    private static void send(HttpExchange exchange, int status, String contentType, byte[] body) throws IOException {
        if (contentType != null) {
            exchange.getResponseHeaders().set("Content-Type", contentType);
        }
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Referrer-Policy", "no-referrer");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, body.length == 0 ? -1 : body.length);
        if (body.length > 0) {
            exchange.getResponseBody().write(body);
        }
    }

    private static String contentType(String path) {
        int dot = path.lastIndexOf('.');
        return switch (dot < 0 ? "" : path.substring(dot + 1)) {
            case "html" -> "text/html; charset=utf-8";
            case "js" -> "text/javascript; charset=utf-8";
            case "css" -> "text/css; charset=utf-8";
            case "json" -> "application/json; charset=utf-8";
            case "svg" -> "image/svg+xml";
            case "ttf" -> "font/ttf";
            case "woff2" -> "font/woff2";
            case "png" -> "image/png";
            default -> "application/octet-stream";
        };
    }
}
