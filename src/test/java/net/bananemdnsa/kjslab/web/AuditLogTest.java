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
    void growsWithoutALimit() throws IOException {
        Path file = dir.resolve("audit.log");
        AuditLog log = new AuditLog(file, Clock.systemUTC());
        for (int i = 0; i < 10; i++) {
            log.log("Dev", null, "write", "x");
        }
        assertEquals(10, Files.readAllLines(file).size());
    }
}
