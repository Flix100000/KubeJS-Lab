package net.bananemdnsa.kjseditor.client;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import net.bananemdnsa.kjseditor.KjsEditor;
import net.bananemdnsa.kjseditor.web.ApiRequest;
import net.bananemdnsa.kjseditor.web.ApiResponse;
import net.bananemdnsa.kjseditor.web.EditorApi;
import net.bananemdnsa.kjseditor.web.HttpError;
import net.bananemdnsa.kjseditor.web.KubeJsFiles;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * The small web server in the player's game. It serves the editor UI and passes every API call
 * through the packet tunnel to whatever server the player is on. It listens on the loopback
 * address only, and API calls must carry the token from the link it handed out.
 */
final class ClientWebServer {
    /** A little longer than the server gives a reload, so the server's own timeout answer gets through. */
    private static final long ANSWER_TIMEOUT_SECONDS = EditorApi.RELOAD_TIMEOUT_SECONDS + 30;
    private static final InetAddress LOOPBACK = loopback();

    private final HttpServer http;
    private final ExecutorService executor;
    private final String token;

    private ClientWebServer() throws IOException {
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

    static ClientWebServer start() throws IOException {
        return new ClientWebServer();
    }

    void stop() {
        http.stop(0);
        executor.shutdownNow();
    }

    private static InetAddress loopback() {
        try {
            return InetAddress.getByAddress(new byte[] {127, 0, 0, 1});
        } catch (java.net.UnknownHostException e) {
            throw new IllegalStateException(e); // Only thrown for a malformed address length.
        }
    }

    /** The token sits in the fragment, which the browser never sends anywhere. */
    String url() {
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
                byte[] body = exchange.getRequestBody().readNBytes(KubeJsFiles.MAX_FILE_BYTES + 1);
                if (body.length > KubeJsFiles.MAX_FILE_BYTES) {
                    throw new HttpError(413, "File too large");
                }
                String rawQuery = exchange.getRequestURI().getRawQuery();
                ApiRequest request = new ApiRequest(exchange.getRequestMethod(), exchange.getRequestURI().getPath(),
                        rawQuery == null ? "" : rawQuery, body);
                send(exchange, ClientTunnel.send(request).get(ANSWER_TIMEOUT_SECONDS, TimeUnit.SECONDS));
            } catch (HttpError e) {
                send(exchange, ApiResponse.text(e.status, e.getMessage()));
            } catch (ExecutionException e) {
                Throwable cause = e.getCause();
                send(exchange, cause instanceof HttpError error
                        ? ApiResponse.text(error.status, error.getMessage())
                        : ApiResponse.text(502, String.valueOf(cause.getMessage())));
            } catch (TimeoutException e) {
                send(exchange, ApiResponse.text(504, "The server did not answer in time"));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private void handleStatic(HttpExchange exchange) throws IOException {
        try (exchange) {
            try {
                checkHost(exchange);
            } catch (HttpError e) {
                send(exchange, ApiResponse.text(e.status, e.getMessage()));
                return;
            }
            String path = exchange.getRequestURI().getPath();
            if (path.equals("/")) {
                path = "/index.html";
            }
            InputStream in = path.contains("..") ? null : KjsEditor.class.getResourceAsStream("/kjseditor_web" + path);
            if (in == null) {
                send(exchange, ApiResponse.text(404, "Not found"));
                return;
            }
            try (in) {
                send(exchange, new ApiResponse(200, contentType(path), Map.of(), in.readAllBytes()));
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

    private static void send(HttpExchange exchange, ApiResponse response) throws IOException {
        if (response.contentType() != null) {
            exchange.getResponseHeaders().set("Content-Type", response.contentType());
        }
        response.headers().forEach((name, value) -> exchange.getResponseHeaders().set(name, value));
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Referrer-Policy", "no-referrer");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        byte[] body = response.body();
        exchange.sendResponseHeaders(response.status(), body.length == 0 ? -1 : body.length);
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
