package net.bananemdnsa.kjslab.dump;

import com.google.gson.Gson;
import net.bananemdnsa.kjslab.web.ApiResponse;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/**
 * Builds each part of the dump once and hands it out with an ETag. What KubeJS and the mods offer
 * does not change while the game runs, so the browser can keep its copy and only asks whether it
 * is still current: a 304 without body is all that crosses the network then.
 */
public final class DumpCache {
    private static final Gson GSON = new Gson();

    private record Entry(byte[] body, String contentType, String etag) {
    }

    private final Map<String, Entry> entries = new ConcurrentHashMap<>();

    /**
     * @param area        which part, e.g. "events"; also the cache key
     * @param build       makes the part; only called the first time
     * @param ifNoneMatch the browser's If-None-Match header, or null
     */
    public ApiResponse respond(String area, Supplier<Object> build, String ifNoneMatch) {
        return respond(area, ifNoneMatch, () -> {
            byte[] json = GSON.toJson(build.get()).getBytes(StandardCharsets.UTF_8);
            return new Entry(json, "application/json; charset=utf-8", etag(json));
        });
    }

    /** The same for a part that is plain text, e.g. TypeScript declarations. */
    public ApiResponse respondText(String area, Supplier<String> build, String ifNoneMatch) {
        return respond(area, ifNoneMatch, () -> {
            byte[] text = build.get().getBytes(StandardCharsets.UTF_8);
            return new Entry(text, "text/plain; charset=utf-8", etag(text));
        });
    }

    private ApiResponse respond(String area, String ifNoneMatch, Supplier<Entry> build) {
        Entry entry = entries.computeIfAbsent(area, key -> build.get());
        // no-cache: the browser may keep it, but must ask before using it again.
        Map<String, String> headers = Map.of("ETag", entry.etag(), "Cache-Control", "no-cache");
        if (matches(ifNoneMatch, entry.etag())) {
            return new ApiResponse(304, null, headers, new byte[0]);
        }
        return new ApiResponse(200, entry.contentType(), headers, entry.body());
    }

    /** Drops everything, for when the game's content may have changed. */
    public void clear() {
        entries.clear();
    }

    /** Drops one part, so it is built again on next use. */
    public void forget(String area) {
        entries.remove(area);
    }

    /**
     * Drops what a data reload replaces: recipe schemas, recipes, tags, loot tables and the server
     * typings. Called after every reload, from the editor or from /reload in game or console.
     */
    public void forgetReloaded() {
        forget("recipes");
        forget("advancements");
        forget("recipe-ids");
        forget("data-ids");
        forget("typings:server");
        forgetPrefix("loot:");
        forgetPrefix("recipe:");
        forgetPrefix("registry:");
        forgetPrefix("loot-sources:");
    }

    /** Drops every part whose name starts with this, e.g. all registries. */
    public void forgetPrefix(String prefix) {
        entries.keySet().removeIf(area -> area.startsWith(prefix));
    }

    /** A strong ETag: quoted, from the content itself, so equal content always gets the same one. */
    static String etag(byte[] json) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(json);
            return "\"" + HexFormat.of().formatHex(digest, 0, 16) + "\"";
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // Every Java runtime ships SHA-256.
        }
    }

    /** If-None-Match may list several tags, or "*". */
    static boolean matches(String ifNoneMatch, String etag) {
        if (ifNoneMatch == null) {
            return false;
        }
        for (String candidate : ifNoneMatch.split(",")) {
            String tag = candidate.trim();
            if (tag.startsWith("W/")) {
                tag = tag.substring(2);
            }
            if (tag.equals("*") || tag.equals(etag)) {
                return true;
            }
        }
        return false;
    }
}
