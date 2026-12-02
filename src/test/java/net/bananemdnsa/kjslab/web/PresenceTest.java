package net.bananemdnsa.kjslab.web;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PresenceTest {
    /** A clock the test moves by hand. */
    private static final class Manual extends Clock {
        Instant now = Instant.parse("2026-12-02T10:00:00Z");

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private final UUID anna = UUID.randomUUID();
    private final UUID ben = UUID.randomUUID();

    @Test
    void showsOthersButNotYourself() {
        Presence presence = new Presence(new Manual());
        presence.report(anna, "Anna", "server_scripts/a.js");
        Map<String, List<String>> seenByBen = presence.report(ben, "Ben", "server_scripts/a.js");
        assertEquals(Map.of("server_scripts/a.js", List.of("Anna")), seenByBen);
        assertEquals(Map.of("server_scripts/a.js", List.of("Ben")), presence.report(anna, "Anna", "server_scripts/a.js"));
    }

    @Test
    void forgetsSomeoneWhoStopsReporting() {
        Manual clock = new Manual();
        Presence presence = new Presence(clock);
        presence.report(anna, "Anna", "server_scripts/a.js");
        clock.now = clock.now.plus(Presence.TTL).plusSeconds(1);
        assertEquals(Map.of(), presence.report(ben, "Ben", "x.js"));
    }

    @Test
    void closingTheFileClearsIt() {
        Presence presence = new Presence(new Manual());
        presence.report(anna, "Anna", "server_scripts/a.js");
        presence.report(anna, "Anna", null);
        assertEquals(Map.of(), presence.report(ben, "Ben", "server_scripts/a.js"));
    }
}
