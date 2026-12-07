package net.bananemdnsa.kjslab.web;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.security.SecureRandom;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The web server behind the browser UI: serves the UI and hands API calls to a {@link Backend}.
 * In a player's game the backend is the packet tunnel to the server; on a dedicated server with
 * the direct web port it is the {@link EditorApi} itself. API calls must carry a token this server
 * handed out, and requests for any host name but the expected ones are refused.
 */
public final class EditorHttpServer {
    private static final Logger LOGGER = LoggerFactory.getLogger(EditorHttpServer.class);
    /** A little longer than the server gives a reload, so the server's own timeout answer gets through. */
    private static final long ANSWER_TIMEOUT_SECONDS = EditorApi.RELOAD_TIMEOUT_SECONDS + 30;

    /** Who a token was handed to. A null player is the server console. */
    public record Identity(UUID player, String name) {
        public static final Identity CONSOLE = new Identity(null, "Server console");
    }

    /** Where API calls go. May answer on any thread. */
    public interface Backend {
        CompletableFuture<ApiResponse> handle(ApiRequest request, Identity who);
    }

    /** Pictures of items. Completes with PNG bytes, or null if there is no picture. */
    public interface IconSource {
        CompletableFuture<byte[]> item(String namespace, String path);

        /**
         * A texture file from the loaded resources, such as {@code minecraft} + {@code item/diamond}
         * for assets/minecraft/textures/item/diamond.png. Null if there is none.
         */
        default CompletableFuture<byte[]> texture(String namespace, String path) {
            return CompletableFuture.completedFuture(null);
        }

        /** A block as the game shows it: its item, or the block model itself when it has none. */
        default CompletableFuture<byte[]> block(String namespace, String path) {
            return item(namespace, path);
        }

        /** An entity drawn as a 3D model. Null where nothing can render (a dedicated server). */
        default CompletableFuture<byte[]> entity(String namespace, String path) {
            return CompletableFuture.completedFuture(null);
        }
    }

    /** An item id as it may appear in an icon URL: lower case, no way out of the folder. */
    private static final Pattern ICON = Pattern.compile(
            "/icons/(item|texture|block|entity)/([a-z0-9_.-]+)/([a-z0-9_./-]+)\\.png");
    private static final long ICON_TIMEOUT_SECONDS = 20;

    /** How long a request may take to arrive; a client that sends slower is cut off. */
    static final long REQUEST_TIMEOUT_SECONDS = 30;
    /** How long an answer may take, a reload included (the request body is read in this time too). */
    static final long RESPONSE_TIMEOUT_SECONDS = ANSWER_TIMEOUT_SECONDS + 30;

    static {
        // The JDK's server waits forever by default: a client that sends a request (or its body) very
        // slowly would hold a connection and one of the few worker threads as long as it likes. The
        // limits are read once, when the first server starts; one set on the command line stays.
        limit("sun.net.httpserver.maxReqTime", REQUEST_TIMEOUT_SECONDS);
        limit("sun.net.httpserver.maxRspTime", RESPONSE_TIMEOUT_SECONDS);
    }

    private static void limit(String property, long seconds) {
        if (System.getProperty(property) == null) {
            System.setProperty(property, Long.toString(seconds));
        }
    }

    private final HttpServer http;
    private final ExecutorService executor;
    private final Backend backend;
    private final IconSource icons;
    private final Set<String> hosts = new HashSet<>();
    private final SecureRandom random = new SecureRandom();
    /** A token is 256 random bits, so looking one up by value leaks nothing useful. */
    private final Map<String, Identity> tokens = new ConcurrentHashMap<>();

    /**
     * @param bind       address and port to listen on; port 0 picks a free one
     * @param extraHosts host names (with port) the browser may use besides the bind address,
     *                   e.g. the public address of a server
     */
    public EditorHttpServer(InetSocketAddress bind, Set<String> extraHosts, Backend backend, IconSource icons)
            throws IOException {
        this.backend = backend;
        this.icons = icons;
        this.http = HttpServer.create(bind, 0);
        int port = http.getAddress().getPort();
        hosts.add(bind.getAddress().getHostAddress() + ":" + port);
        hosts.add("localhost:" + port);
        hosts.add("127.0.0.1:" + port);
        extraHosts.forEach(host -> hosts.add(host.toLowerCase(Locale.ROOT)));
        this.executor = Executors.newFixedThreadPool(4, runnable -> {
            Thread thread = new Thread(runnable, "KubeJS Lab web");
            thread.setDaemon(true);
            return thread;
        });
        http.setExecutor(executor);
        http.createContext("/api/", this::handleApi);
        http.createContext("/icons/", this::handleIcon);
        http.createContext("/", this::handleStatic);
        http.start();
        LOGGER.info("KubeJS Lab listening on {}", http.getAddress());
    }

    public void stop() {
        http.stop(0);
        executor.shutdownNow();
    }

    public int port() {
        return http.getAddress().getPort();
    }

    /** A new token for this identity; an older one of the same identity stops working. */
    public String issueToken(Identity who) {
        tokens.values().removeIf(who::equals);
        byte[] secret = new byte[32];
        random.nextBytes(secret);
        String token = HexFormat.of().formatHex(secret);
        tokens.put(token, who);
        return token;
    }

    /** The token goes in the fragment, which the browser never sends anywhere. */
    public static String link(String base, String token) {
        return base + "/#token=" + token;
    }

    /**
     * The Host headers a browser sends for this URL: with the port, and without it when the port
     * is the default one for the scheme.
     */
    public static Set<String> hostsOf(String url) {
        URI uri = URI.create(url.trim());
        String host = uri.getHost();
        if (host == null) {
            throw new IllegalArgumentException("publicUrl has no host: " + url);
        }
        host = host.toLowerCase(Locale.ROOT);
        int defaultPort = "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
        int port = uri.getPort() == -1 ? defaultPort : uri.getPort();
        Set<String> hosts = new HashSet<>();
        hosts.add(host + ":" + port);
        if (port == defaultPort) {
            hosts.add(host);
        }
        return hosts;
    }

    private void handleApi(HttpExchange exchange) throws IOException {
        try (exchange) {
            try {
                checkHost(exchange);
                Identity who = identify(exchange);
                // Sounds and pictures may be larger than a script; everything else keeps the file limit.
                int limit = exchange.getRequestURI().getPath().equals("/api/asset") ? KubeJsFiles.MAX_ASSET_BYTES : KubeJsFiles.MAX_FILE_BYTES;
                byte[] body = exchange.getRequestBody().readNBytes(limit + 1);
                if (body.length > limit) {
                    throw new HttpError(413, "File too large");
                }
                String rawQuery = exchange.getRequestURI().getRawQuery();
                Map<String, String> headers = new HashMap<>();
                for (String name : ApiRequest.FORWARDED_HEADERS) {
                    String value = exchange.getRequestHeaders().getFirst(name);
                    if (value != null) {
                        headers.put(name, value);
                    }
                }
                ApiRequest request = new ApiRequest(exchange.getRequestMethod(), exchange.getRequestURI().getPath(),
                        rawQuery == null ? "" : rawQuery, body, headers);
                send(exchange, backend.handle(request, who).get(ANSWER_TIMEOUT_SECONDS, TimeUnit.SECONDS));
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
            } catch (RuntimeException | StackOverflowError e) {
                // Otherwise the web server drops the connection without a word, in the log or the browser.
                LOGGER.error("KubeJS Lab request failed: {} {}", exchange.getRequestMethod(),
                        exchange.getRequestURI().getPath(), e);
                send(exchange, ApiResponse.text(500, String.valueOf(e.getMessage())));
            }
        }
    }

    /**
     * Icons need no token: an image tag cannot send one, and pictures of items give nothing away.
     * The host check still applies.
     */
    private void handleIcon(HttpExchange exchange) throws IOException {
        try (exchange) {
            try {
                checkHost(exchange);
                Matcher match = ICON.matcher(exchange.getRequestURI().getPath());
                if (!match.matches() || match.group(3).contains("..") || icons == null) {
                    throw new HttpError(404, "No such icon");
                }
                String kind = match.group(1);
                boolean texture = kind.equals("texture");
                byte[] png = (switch (kind) {
                    case "texture" -> icons.texture(match.group(2), match.group(3));
                    case "block" -> icons.block(match.group(2), match.group(3));
                    case "entity" -> icons.entity(match.group(2), match.group(3));
                    default -> icons.item(match.group(2), match.group(3));
                }).get(ICON_TIMEOUT_SECONDS, TimeUnit.SECONDS);
                if (png == null) {
                    throw new HttpError(404, "No such icon");
                }
                // Items do not change while the game runs; an hour saves re-rendering on every page.
                // Textures can change with a resource reload, so they are fetched fresh.
                send(exchange, new ApiResponse(200, "image/png", Map.of("Cache-Control", texture ? "no-cache" : "max-age=3600"), png));
            } catch (HttpError e) {
                send(exchange, ApiResponse.text(e.status, e.getMessage()));
            } catch (ExecutionException | TimeoutException e) {
                send(exchange, ApiResponse.text(404, "No such icon"));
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
            InputStream in = path.contains("..") ? null : EditorHttpServer.class.getResourceAsStream("/kjslab_web" + path);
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
     * name of its own at this address and talk to the server from the browser (DNS rebinding).
     */
    private void checkHost(HttpExchange exchange) {
        String host = exchange.getRequestHeaders().getFirst("Host");
        if (host == null || !hosts.contains(host.toLowerCase(Locale.ROOT))) {
            throw new HttpError(403, "Wrong host");
        }
    }

    private Identity identify(HttpExchange exchange) {
        String header = exchange.getRequestHeaders().getFirst("Authorization");
        Identity who = header != null && header.startsWith("Bearer ") ? tokens.get(header.substring(7)) : null;
        if (who == null) {
            throw new HttpError(401, "Missing or wrong token");
        }
        return who;
    }

    private static void send(HttpExchange exchange, ApiResponse response) throws IOException {
        if (response.contentType() != null) {
            exchange.getResponseHeaders().set("Content-Type", response.contentType());
        }
        response.headers().forEach((name, value) -> exchange.getResponseHeaders().set(name, value));
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Referrer-Policy", "no-referrer");
        // No other page may show the editor in a frame (clicks through an invisible editor).
        exchange.getResponseHeaders().set("X-Frame-Options", "DENY");
        exchange.getResponseHeaders().set("Content-Security-Policy", "frame-ancestors 'none'");
        if (!response.headers().containsKey("Cache-Control")) {
            exchange.getResponseHeaders().set("Cache-Control", "no-store");
        }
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
            // Blockly's media: pictures, cursors and (unused, sounds are off) click sounds.
            case "gif" -> "image/gif";
            case "cur" -> "image/x-icon";
            case "mp3" -> "audio/mpeg";
            default -> "application/octet-stream";
        };
    }
}
