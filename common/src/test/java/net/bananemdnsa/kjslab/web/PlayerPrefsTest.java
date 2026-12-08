package net.bananemdnsa.kjslab.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.file.Path;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class PlayerPrefsTest {
    @TempDir
    Path dir;

    @Test
    void emptyUntilWritten() throws Exception {
        assertEquals("{}", new PlayerPrefs(dir).read(UUID.randomUUID()));
    }

    @Test
    void eachPlayerKeepsTheirOwn() throws Exception {
        PlayerPrefs prefs = new PlayerPrefs(dir.resolve("players"));
        UUID alex = UUID.randomUUID();
        UUID steve = UUID.randomUUID();
        prefs.write(alex, "{\"kjslab.lang\":\"de\"}");
        prefs.write(steve, "{\"kjslab.lang\":\"en\"}");
        prefs.write(null, "{\"kjslab.help\":\"compact\"}");
        assertEquals("{\"kjslab.lang\":\"de\"}", prefs.read(alex));
        assertEquals("{\"kjslab.lang\":\"en\"}", prefs.read(steve));
        assertEquals("{\"kjslab.help\":\"compact\"}", prefs.read(null));
    }

    @Test
    void refusesAnythingButASmallObject() {
        PlayerPrefs prefs = new PlayerPrefs(dir);
        UUID player = UUID.randomUUID();
        assertThrows(IllegalArgumentException.class, () -> prefs.write(player, "[1, 2]"));
        assertThrows(IllegalArgumentException.class, () -> prefs.write(player, "{broken"));
        assertThrows(IllegalArgumentException.class, () -> prefs.write(player, "{\"a\":\"" + "x".repeat(PlayerPrefs.MAX_BYTES) + "\"}"));
    }
}
