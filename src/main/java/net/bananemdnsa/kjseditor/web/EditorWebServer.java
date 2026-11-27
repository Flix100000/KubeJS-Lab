package net.bananemdnsa.kjseditor.web;

import com.google.gson.Gson;
import com.google.gson.JsonParseException;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import net.bananemdnsa.kjseditor.KjsEditor;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.packs.repository.PackRepository;
import net.neoforged.fml.loading.FMLPaths;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The local HTTP server behind the browser UI. It listens on the loopback address only, and every
 * API call has to carry the token from the link {@code /kjseditor} hands out.
 */
public final class EditorWebServer {
    private static final Gson GSON = new Gson();
    /** Carries a file's hash on reads and writes, so the next save can be checked against it. */
    private static final String HASH_HEADER = "X-File-Hash";
    private static final int MAX_HASH_PATHS = 500;

    /** How long the browser waits for a reload before it is told to look again later. */
    private static final long RELOAD_TIMEOUT_SECONDS = 120;

    private static final class HashRequest {
        List<String> paths;
    }

    private static final InetAddress LOOPBACK = loopback();
    private static EditorWebServer instance;

    private final MinecraftServer server;
    private final HttpServer http;
    private final ExecutorService executor;
    private final String token;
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

        byte[] secret = new byte[32];
        new SecureRandom().nextBytes(secret);
        this.token = HexFormat.of().formatHex(secret);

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

    /** The token sits in the fragment, which the browser never sends anywhere. */
    public String url() {
        return "http://127.0.0.1:" + port() + "/#token=" + token;
    }

    private int port() {
        return http.getAddress().getPort();
    }

    private void handleApi(HttpExchange exchange) throws IOException {
        try (exchange) {
            try {
                checkHost(exchange);
                checkToken(exchange);
                route(exchange);
            } catch (HttpError e) {
                send(exchange, e.status, "text/plain", e.getMessage().getBytes(StandardCharsets.UTF_8));
            } catch (IOException | RuntimeException e) {
                KjsEditor.LOGGER.error("KubeJS Editor request failed: {} {}",
                        exchange.getRequestMethod(), exchange.getRequestURI().getPath(), e);
                send(exchange, 500, "text/plain", String.valueOf(e.getMessage()).getBytes(StandardCharsets.UTF_8));
            }
        }
    }

    private void route(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod();
        String path = exchange.getRequestURI().getPath();

        switch (method + " " + path) {
            case "GET /api/files" -> sendJson(exchange, Map.of("files", files.list()));
            case "GET /api/file" -> {
                KubeJsFiles.FileContent content = files.readWithHash(query(exchange, "path"));
                exchange.getResponseHeaders().set(HASH_HEADER, content.hash());
                send(exchange, 200, "text/plain; charset=utf-8", content.text().getBytes(StandardCharsets.UTF_8));
            }
            case "PUT /api/file" -> {
                String hash = files.write(query(exchange, "path"), readBody(exchange), optionalQuery(exchange, "expected"));
                exchange.getResponseHeaders().set(HASH_HEADER, hash);
                send(exchange, 204, null, new byte[0]);
            }
            case "POST /api/hashes" -> {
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
                files.createFile(query(exchange, "path"));
                send(exchange, 201, null, new byte[0]);
            }
            case "POST /api/folder" -> {
                files.createFolder(query(exchange, "path"));
                send(exchange, 201, null, new byte[0]);
            }
            case "POST /api/move" -> {
                files.move(query(exchange, "from"), query(exchange, "to"));
                send(exchange, 204, null, new byte[0]);
            }
            case "DELETE /api/entry" -> {
                files.delete(query(exchange, "path"));
                send(exchange, 204, null, new byte[0]);
            }
            case "GET /api/history" -> sendJson(exchange, Map.of("versions", files.versions(query(exchange, "path"))));
            case "GET /api/history/version" -> send(exchange, 200, "text/plain; charset=utf-8",
                    files.readVersion(query(exchange, "path"), query(exchange, "id")).getBytes(StandardCharsets.UTF_8));
            case "GET /api/trash" -> sendJson(exchange, Map.of("entries", files.listTrash()));
            case "POST /api/trash/restore" -> sendJson(exchange, Map.of("path",
                    files.restoreFromTrash(query(exchange, "id"), optionalQuery(exchange, "to"))));
            case "POST /api/check" -> {
                String script = query(exchange, "path");
                String source = new String(readBody(exchange), StandardCharsets.UTF_8);
                List<ScriptCheck.Problem> problems = script.endsWith(".js") ? ScriptCheck.check(source, script) : List.of();
                sendJson(exchange, Map.of("problems", problems));
            }
            case "GET /api/problems" -> sendJson(exchange, problems());
            case "POST /api/reload" -> {
                long started = System.currentTimeMillis();
                reloadAndWait();
                lastReload = started;
                sendJson(exchange, problems());
            }
            default -> throw new HttpError(404, "Unknown endpoint: " + method + " " + path);
        }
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

    private void checkToken(HttpExchange exchange) {
        String header = exchange.getRequestHeaders().getFirst("Authorization");
        byte[] expected = ("Bearer " + token).getBytes(StandardCharsets.UTF_8);
        byte[] actual = header == null ? new byte[0] : header.getBytes(StandardCharsets.UTF_8);
        if (!MessageDigest.isEqual(expected, actual)) {
            throw new HttpError(401, "Missing or wrong token");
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
