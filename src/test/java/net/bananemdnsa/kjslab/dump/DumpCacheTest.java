package net.bananemdnsa.kjslab.dump;

import net.bananemdnsa.kjslab.web.ApiResponse;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DumpCacheTest {
    record Group(String name, List<String> events) {
    }

    @Test
    void buildsOnceAndAnswersWithAnEtag() {
        DumpCache cache = new DumpCache();
        AtomicInteger builds = new AtomicInteger();
        ApiResponse first = cache.respond("events", () -> {
            builds.incrementAndGet();
            return Map.of("groups", List.of(new Group("ServerEvents", List.of("recipes"))));
        }, null);
        ApiResponse second = cache.respond("events", () -> {
            builds.incrementAndGet();
            return Map.of();
        }, null);

        assertEquals(1, builds.get());
        assertEquals(200, first.status());
        assertTrue(new String(first.body(), StandardCharsets.UTF_8).contains("\"recipes\""));
        assertEquals(first.headers().get("ETag"), second.headers().get("ETag"));
        assertEquals("no-cache", first.headers().get("Cache-Control"));
    }

    @Test
    void aMatchingEtagGetsA304WithoutBody() {
        DumpCache cache = new DumpCache();
        String etag = cache.respond("meta", () -> Map.of("minecraft", "1.21.1"), null).headers().get("ETag");

        ApiResponse again = cache.respond("meta", Map::of, etag);
        assertEquals(304, again.status());
        assertEquals(0, again.body().length);
        assertEquals(etag, again.headers().get("ETag"));

        assertEquals(200, cache.respond("meta", Map::of, "\"something-else\"").status());
        assertEquals(304, cache.respond("meta", Map::of, "\"a\", W/" + etag).status());
    }

    @Test
    void aForgottenPartIsBuiltAgain() {
        DumpCache cache = new DumpCache();
        AtomicInteger builds = new AtomicInteger();
        cache.respond("recipes", () -> Map.of("n", builds.incrementAndGet()), null);
        cache.respond("recipes", () -> Map.of("n", builds.incrementAndGet()), null);
        cache.forget("recipes");
        ApiResponse rebuilt = cache.respond("recipes", () -> Map.of("n", builds.incrementAndGet()), null);
        assertEquals(2, builds.get());
        assertTrue(new String(rebuilt.body(), StandardCharsets.UTF_8).contains("2"));
    }

    @Test
    void aReloadDropsWhatItReplacesAndKeepsTheRest() {
        DumpCache cache = new DumpCache();
        AtomicInteger builds = new AtomicInteger();
        List<String> reloaded = List.of("recipes", "recipe-ids", "data-ids", "typings:server",
                "loot:minecraft:chests/simple_dungeon", "recipe:minecraft:chest", "registry:minecraft:item");
        List<String> kept = List.of("events", "meta", "typings:startup");
        for (String area : reloaded) {
            cache.respond(area, () -> Map.of("n", builds.incrementAndGet()), null);
        }
        for (String area : kept) {
            cache.respond(area, () -> Map.of("n", builds.incrementAndGet()), null);
        }
        int before = builds.get();

        cache.forgetReloaded();
        for (String area : reloaded) {
            cache.respond(area, () -> Map.of("n", builds.incrementAndGet()), null);
        }
        for (String area : kept) {
            cache.respond(area, () -> Map.of("n", builds.incrementAndGet()), null);
        }
        assertEquals(before + reloaded.size(), builds.get());
    }

    @Test
    void etagsFollowTheContent() {
        String a = DumpCache.etag("{\"a\":1}".getBytes(StandardCharsets.UTF_8));
        assertEquals(a, DumpCache.etag("{\"a\":1}".getBytes(StandardCharsets.UTF_8)));
        assertNotEquals(a, DumpCache.etag("{\"a\":2}".getBytes(StandardCharsets.UTF_8)));
        assertTrue(a.startsWith("\"") && a.endsWith("\""));
        assertTrue(DumpCache.matches("*", a));
        assertFalse(DumpCache.matches(null, a));
    }
}
