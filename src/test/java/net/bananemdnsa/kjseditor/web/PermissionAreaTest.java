package net.bananemdnsa.kjseditor.web;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PermissionAreaTest {
    @TempDir
    Path gameDir;
    KubeJsFiles files;

    @BeforeEach
    void setUp() throws IOException {
        Path root = gameDir.resolve("kubejs");
        files = new KubeJsFiles(root, gameDir.resolve("kjseditor/trash"), gameDir.resolve("kjseditor/history"));
        Files.createDirectories(root.resolve("server_scripts"));
        Files.createDirectories(root.resolve("config"));
    }

    @Test
    void topFoldersMapToTheirSide() {
        assertEquals(Area.STARTUP, Area.ofFolder("startup_scripts"));
        assertEquals(Area.SERVER, Area.ofFolder("server_scripts"));
        assertEquals(Area.SERVER, Area.ofFolder("data"));
        assertEquals(Area.CLIENT, Area.ofFolder("client_scripts"));
        assertEquals(Area.CLIENT, Area.ofFolder("assets"));
        assertEquals(Area.OTHER, Area.ofFolder("config"));
        assertEquals(Area.OTHER, Area.ofFolder("README.md"));
    }

    @Test
    void namesAreComparedTheWayWindowsDoes() {
        assertEquals(Area.SERVER, Area.ofFolder("Server_Scripts"));
        assertEquals(Area.SERVER, Area.ofFolder("server_scripts. "));
    }

    @Test
    void areaFollowsThePathWhereItReallyEndsUp() throws IOException {
        assertEquals(Area.SERVER, files.area("server_scripts/recipes.js"));
        assertEquals(Area.SERVER, files.area("config/../server_scripts/recipes.js"));
        assertEquals(Area.SERVER, files.area("server_scripts/new/folder/file.js"));
        assertEquals(Area.SERVER, files.area("server_scripts"));
        assertEquals(Area.OTHER, files.area("config/settings.json"));
        assertEquals(Area.CLIENT, files.area("client_scripts/not_there_yet.js"));
    }

    @Test
    void areaRefusesPathsOutsideKubeJs() {
        assertEquals(403, assertThrows(HttpError.class, () -> files.area("../options.txt")).status);
        assertEquals(403, assertThrows(HttpError.class, () -> files.area("server_scripts/../../x.js")).status);
    }

    @Test
    void auditLogAppendsOneLinePerEntry() throws IOException {
        Path log = gameDir.resolve("kjseditor/audit.log");
        AuditLog audit = new AuditLog(log, Clock.fixed(Instant.parse("2026-11-27T12:00:00Z"), ZoneOffset.UTC));
        UUID uuid = UUID.fromString("00000000-0000-0000-0000-000000000001");
        audit.log("Dev", uuid, "write", "server_scripts/a.js");
        audit.log("Dev", uuid, "denied", "kjseditor.reload\nreload");

        List<String> lines = Files.readAllLines(log);
        assertEquals(List.of(
                "2026-11-27 12:00:00 Dev (00000000-0000-0000-0000-000000000001) write server_scripts/a.js",
                "2026-11-27 12:00:00 Dev (00000000-0000-0000-0000-000000000001) denied kjseditor.reload reload"), lines);
        assertTrue(Files.exists(log));
    }
}
