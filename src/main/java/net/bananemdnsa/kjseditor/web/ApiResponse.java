package net.bananemdnsa.kjseditor.web;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * The server's answer to an {@link ApiRequest}.
 *
 * @param contentType null for a reply without body
 * @param headers     extra headers for the browser, such as a file's hash
 */
public record ApiResponse(int status, String contentType, Map<String, String> headers, byte[] body) {
    public static ApiResponse empty(int status) {
        return new ApiResponse(status, null, Map.of(), new byte[0]);
    }

    public static ApiResponse text(int status, String text) {
        return new ApiResponse(status, "text/plain; charset=utf-8", Map.of(), text.getBytes(StandardCharsets.UTF_8));
    }
}
