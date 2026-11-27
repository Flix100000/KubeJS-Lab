package net.bananemdnsa.kjseditor.web;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * One call from the browser to the editor API, as it travels from the player's game to the server.
 *
 * @param rawQuery the URL query as the browser sent it (still encoded), "" if there was none
 * @param headers  the few request headers the API looks at ({@link #FORWARDED_HEADERS}), names in
 *                 lower case
 */
public record ApiRequest(String method, String path, String rawQuery, byte[] body, Map<String, String> headers) {
    /** Request headers passed on to the API; everything else stays in the web server. */
    public static final Set<String> FORWARDED_HEADERS = Set.of("if-none-match");

    public ApiRequest(String method, String path, String rawQuery, byte[] body) {
        this(method, path, rawQuery, body, Map.of());
    }

    /** @return the header's value, or null */
    public String header(String name) {
        return headers.get(name.toLowerCase(Locale.ROOT));
    }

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
