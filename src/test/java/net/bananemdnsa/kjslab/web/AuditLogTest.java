package net.bananemdnsa.kjslab.web;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AuditLogTest {
    @TempDir
    Path dir;

    @Test
    void rotatesPastTheSizeLimit() throws IOException {
        Path file = dir.resolve("audit.log");
        AuditLog log = new AuditLog(file, Clock.systemUTC(), 200);
        for (int i = 0; i < 10; i++) {
            log.log("Dev", null, "write", "server_scripts/file" + i + ".js");
        }
        assertTrue(Files.exists(dir.resolve("audit.log.1")), "older lines moved aside");
        assertTrue(Files.size(file) < 200 + 120, "the current log starts over");
    }

    @Test
    void readsTheNewestEntriesBack() throws IOException {
        AuditLog log = new AuditLog(dir.resolve("audit.log"), Clock.systemUTC());
        java.util.UUID felix = java.util.UUID.randomUUID();
        log.log("Felix", felix, "write", "server_scripts/a.js");
        log.log("Server console", null, "open web", "");
        log.log("Felix", felix, "reload scripts", "");
        log.log("Anna", java.util.UUID.randomUUID(), "move", "a.js -> b.js");
        java.util.List<AuditLog.Entry> entries = log.recent(3);
        assertEquals(3, entries.size());
        assertEquals("Server console", entries.get(0).who());
        assertEquals("open web", entries.get(0).action());
        assertEquals("console", entries.get(0).player());
        assertEquals("reload scripts", entries.get(1).action());
        assertEquals("", entries.get(1).detail());
        assertEquals("Anna", entries.get(2).who());
        assertEquals("move", entries.get(2).action());
        assertEquals("a.js -> b.js", entries.get(2).detail());
        assertEquals(4, log.recent(100).size());
        assertEquals("server_scripts/a.js", log.recent(100).get(0).detail());
    }

    @Test
    void skipsLinesThatAreNotEntries() throws IOException {
        Path file = dir.resolve("audit.log");
        Files.writeString(file, "garbage\n2026-12-02 10:00:00 Dev (console) write x.js\n\n");
        assertEquals(1, new AuditLog(file, Clock.systemUTC()).recent(10).size());
    }

    @Test
    void growsWithoutALimit() throws IOException {
        Path file = dir.resolve("audit.log");
        AuditLog log = new AuditLog(file, Clock.systemUTC());
        for (int i = 0; i < 10; i++) {
            log.log("Dev", null, "write", "x");
        }
        assertEquals(10, Files.readAllLines(file).size());
    }
}
