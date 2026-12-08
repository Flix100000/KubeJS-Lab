package net.bananemdnsa.kjslab.web;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/**
 * Who has which file open in the editor right now, so two people notice before they overwrite each
 * other. Each editor reports its open file every few seconds; a report older than {@link #TTL}
 * counts as gone. Kept in memory only, nothing locks.
 */
public final class Presence {
    public static final Duration TTL = Duration.ofSeconds(30);

    private record Seen(String name, String path, Instant at) {
    }

    private final Clock clock;
    private final Map<UUID, Seen> seen = new LinkedHashMap<>();

    public Presence(Clock clock) {
        this.clock = clock;
    }

    /** The player has this file open now (null or empty: none). Returns the others on every file. */
    public synchronized Map<String, List<String>> report(UUID player, String name, String path) {
        if (path == null || path.isEmpty()) {
            seen.remove(player);
        } else {
            seen.put(player, new Seen(name, path, clock.instant()));
        }
        Instant cutoff = clock.instant().minus(TTL);
        seen.values().removeIf(s -> s.at().isBefore(cutoff));
        Map<String, List<String>> others = new TreeMap<>();
        seen.forEach((uuid, s) -> {
            if (!uuid.equals(player)) {
                others.computeIfAbsent(s.path(), k -> new ArrayList<>()).add(s.name());
            }
        });
        return others;
    }
}
