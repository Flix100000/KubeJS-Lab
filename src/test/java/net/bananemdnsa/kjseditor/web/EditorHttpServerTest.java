package net.bananemdnsa.kjseditor.web;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EditorHttpServerTest {
    private static final EditorHttpServer.Identity ALEX = new EditorHttpServer.Identity(UUID.randomUUID(), "Alex");

    EditorHttpServer server;
    final List<EditorHttpServer.Identity> seen = new CopyOnWriteArrayList<>();

    @BeforeEach
    void setUp() throws IOException {
        server = new EditorHttpServer(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0),
                Set.of("editor.example.com"), (request, who) -> {
                    seen.add(who);
                    if (request.path().equals("/api/dump/meta")) {
                        String etag = "\"v1\"";
                        Map<String, String> headers = Map.of("ETag", etag, "Cache-Control", "no-cache");
                        return CompletableFuture.completedFuture(etag.equals(request.header("If-None-Match"))
                                ? new ApiResponse(304, null, headers, new byte[0])
                                : new ApiResponse(200, "application/json", headers, "{}".getBytes(StandardCharsets.UTF_8)));
                    }
                    return CompletableFuture.completedFuture(new ApiResponse(200, "text/plain; charset=utf-8",
                            Map.of("X-File-Hash", "abc"),
                            (request.method() + " " + request.path() + " " + request.optionalQuery("path") + " "
                                    + request.bodyText()).getBytes(StandardCharsets.UTF_8)));
                }, (namespace, path) -> CompletableFuture.completedFuture(
                        namespace.equals("minecraft") && path.equals("stone") ? new byte[] {1, 2, 3} : null));
    }

    @AfterEach
    void tearDown() {
        server.stop();
    }

    private String request(String method, String path, String host, String token, String body) throws IOException {
        return request(method, path, host, token, body, "");
    }

    /** Raw HTTP, so the Host header can be set freely (Java's HttpClient refuses to). */
    private String request(String method, String path, String host, String token, String body, String extraHeaders)
            throws IOException {
        try (Socket socket = new Socket(InetAddress.getLoopbackAddress(), server.port())) {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            String head = method + " " + path + " HTTP/1.1\r\nHost: " + host + "\r\n"
                    + (token == null ? "" : "Authorization: Bearer " + token + "\r\n")
                    + extraHeaders + "Content-Length: " + bytes.length + "\r\nConnection: close\r\n\r\n";
            OutputStream out = socket.getOutputStream();
            out.write(head.getBytes(StandardCharsets.UTF_8));
            out.write(bytes);
            out.flush();
            InputStream in = socket.getInputStream();
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private String local() {
        return "127.0.0.1:" + server.port();
    }

    @Test
    void forwardsApiCallsWithTheTokensIdentity() throws IOException {
        String token = server.issueToken(ALEX);
        String response = request("PUT", "/api/file?path=server_scripts%2Fa.js", local(), token, "hello");
        assertTrue(response.startsWith("HTTP/1.1 200"), response);
        assertTrue(response.contains("PUT /api/file server_scripts/a.js hello"), response);
        assertTrue(response.toLowerCase().contains("x-file-hash: abc"), response);
        assertEquals(List.of(ALEX), seen);
    }

    @Test
    void refusesMissingWrongAndReplacedTokens() throws IOException {
        assertTrue(request("GET", "/api/me", local(), null, "").startsWith("HTTP/1.1 401"));
        assertTrue(request("GET", "/api/me", local(), "00ff", "").startsWith("HTTP/1.1 401"));
        String first = server.issueToken(ALEX);
        String second = server.issueToken(ALEX);
        assertTrue(request("GET", "/api/me", local(), first, "").startsWith("HTTP/1.1 401"));
        assertTrue(request("GET", "/api/me", local(), second, "").startsWith("HTTP/1.1 200"));
        assertEquals(1, seen.size());
    }

    @Test
    void refusesForeignHostNames() throws IOException {
        String token = server.issueToken(ALEX);
        assertTrue(request("GET", "/api/me", "evil.example.org:" + server.port(), token, "").startsWith("HTTP/1.1 403"));
        assertTrue(request("GET", "/", "evil.example.org", null, "").startsWith("HTTP/1.1 403"));
        assertTrue(request("GET", "/api/me", "Editor.Example.com", token, "").startsWith("HTTP/1.1 200"));
        assertTrue(request("GET", "/api/me", "localhost:" + server.port(), token, "").startsWith("HTTP/1.1 200"));
        assertTrue(seen.size() == 2);
    }

    @Test
    void staticFilesNeverLeaveTheUiFolder() throws IOException {
        assertTrue(request("GET", "/../kjseditor/web/EditorHttpServer.class", local(), null, "").startsWith("HTTP/1.1 404"));
        assertTrue(request("GET", "/no-such-file.js", local(), null, "").startsWith("HTTP/1.1 404"));
    }

    @Test
    void conditionalRequestsReachTheBackendAndKeepItsCacheHeader() throws IOException {
        String token = server.issueToken(ALEX);
        String fresh = request("GET", "/api/dump/meta", local(), token, "");
        assertTrue(fresh.startsWith("HTTP/1.1 200"), fresh);
        assertTrue(fresh.toLowerCase().contains("cache-control: no-cache"), fresh);
        String again = request("GET", "/api/dump/meta", local(), token, "", "If-None-Match: \"v1\"\r\n");
        assertTrue(again.startsWith("HTTP/1.1 304"), again);
    }

    @Test
    void iconsNeedNoTokenButAValidHostAndName() throws IOException {
        String icon = request("GET", "/icons/item/minecraft/stone.png", local(), null, "");
        assertTrue(icon.startsWith("HTTP/1.1 200"), icon);
        assertTrue(icon.toLowerCase().contains("content-type: image/png"), icon);
        assertTrue(request("GET", "/icons/item/minecraft/dirt.png", local(), null, "").startsWith("HTTP/1.1 404"));
        assertTrue(request("GET", "/icons/item/minecraft/../../x.png", local(), null, "").startsWith("HTTP/1.1 404"));
        assertTrue(request("GET", "/icons/item/Minecraft/Stone.png", local(), null, "").startsWith("HTTP/1.1 404"));
        assertTrue(request("GET", "/icons/item/minecraft/stone.png", "evil.example.org", null, "").startsWith("HTTP/1.1 403"));
    }

    @Test
    void publicUrlsGiveTheHostHeadersBrowsersSend() {
        assertEquals(Set.of("editor.example.com:443", "editor.example.com"),
                EditorHttpServer.hostsOf("https://Editor.Example.com/"));
        assertEquals(Set.of("10.0.0.5:8765"), EditorHttpServer.hostsOf("http://10.0.0.5:8765"));
        assertEquals(Set.of("mc.example.com:80", "mc.example.com"), EditorHttpServer.hostsOf("http://mc.example.com"));
    }
}
