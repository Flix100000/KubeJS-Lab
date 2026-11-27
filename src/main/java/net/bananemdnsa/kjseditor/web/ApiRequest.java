package net.bananemdnsa.kjseditor.web;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/**
 * One call from the browser to the editor API, as it travels from the player's game to the server.
 *
 * @param rawQuery the URL query as the browser sent it (still encoded), "" if there was none
 */
public record ApiRequest(String method, String path, String rawQuery, byte[] body) {
    public String query(String name) {
        String value = optionalQuery(name);
        if (value == null) {
            throw new HttpError(400, "Missing query parameter: " + name);
        }
        return value;
    }

    public String optionalQuery(String name) {
        if (rawQuery == null || rawQuery.isEmpty()) {
            return null;
        }
        for (String pair : rawQuery.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0 && pair.substring(0, eq).equals(name)) {
                return URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    public String bodyText() {
        return new String(body, StandardCharsets.UTF_8);
    }
}
