package net.bananemdnsa.kjslab;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LegacyNamesTest {
    @TempDir
    Path dir;

    @Test
    void movesTheOldFolderWithItsContent() throws Exception {
        Path old = dir.resolve("kjseditor");
        Files.createDirectories(old.resolve("history"));
        Files.writeString(old.resolve("audit.log"), "line");
        assertTrue(LegacyNames.move(old, dir.resolve("kjslab")));
        assertFalse(Files.exists(old));
        assertEquals("line", Files.readString(dir.resolve("kjslab/audit.log")));
        assertTrue(Files.isDirectory(dir.resolve("kjslab/history")));
    }

    @Test
    void neverOverwritesWhatTheNewNameAlreadyHas() throws Exception {
        Files.writeString(dir.resolve("old.toml"), "old");
        Files.writeString(dir.resolve("new.toml"), "new");
        assertFalse(LegacyNames.move(dir.resolve("old.toml"), dir.resolve("new.toml")));
        assertEquals("new", Files.readString(dir.resolve("new.toml")));
        assertEquals("old", Files.readString(dir.resolve("old.toml")));
    }

    @Test
    void nothingToMoveIsFine() {
        assertFalse(LegacyNames.move(dir.resolve("missing"), dir.resolve("kjslab")));
    }
}
