package net.bananemdnsa.kjseditor.web;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class KubeJsFilesTest {
    @TempDir
    Path gameDir;
    Path root;
    Path trash;
    KubeJsFiles files;

    @BeforeEach
    void setUp() {
        root = gameDir.resolve("kubejs");
        trash = gameDir.resolve("kjseditor/trash");
        files = new KubeJsFiles(root, trash);
    }

    private int status(ThrowingRunnable action) {
        return assertThrows(HttpError.class, action::run).status;
    }

    interface ThrowingRunnable {
        void run() throws IOException;
    }

    @Test
    void writesAndReadsInsideKubeJs() throws IOException {
        files.write("server_scripts/recipes.js", "// hi".getBytes(StandardCharsets.UTF_8));
        assertEquals("// hi", files.read("server_scripts/recipes.js"));
        assertTrue(files.list().contains(new KubeJsFiles.Entry("server_scripts", true)));
        assertTrue(files.list().contains(new KubeJsFiles.Entry("server_scripts/recipes.js", false)));
    }

    @Test
    void refusesPathsOutsideKubeJs() throws IOException {
        files.write("a.js", new byte[0]);
        assertEquals(403, status(() -> files.read("../options.txt")));
        assertEquals(403, status(() -> files.createFile("../evil.js")));
        assertEquals(403, status(() -> files.createFolder("..")));
        assertEquals(403, status(() -> files.delete(".")));
        assertEquals(403, status(() -> files.move("a.js", "../../a.js")));
    }

    @Test
    void refusesFileTypesTheEditorCannotOpen() {
        assertEquals(415, status(() -> files.createFile("textures/stone.png")));
        assertEquals(415, status(() -> files.createFile("noextension")));
    }

    @Test
    void createNeverOverwrites() throws IOException {
        files.write("a.js", "keep".getBytes(StandardCharsets.UTF_8));
        assertEquals(409, status(() -> files.createFile("a.js")));
        assertEquals("keep", files.read("a.js"));

        files.createFolder("lib");
        assertEquals(409, status(() -> files.createFolder("lib")));
    }

    @Test
    void movesFilesAndFoldersButNeverOntoSomething() throws IOException {
        files.write("server_scripts/a.js", "a".getBytes(StandardCharsets.UTF_8));
        files.write("server_scripts/b.js", "b".getBytes(StandardCharsets.UTF_8));

        assertEquals(409, status(() -> files.move("server_scripts/a.js", "server_scripts/b.js")));
        assertEquals(415, status(() -> files.move("server_scripts/a.js", "server_scripts/a.png")));

        files.move("server_scripts/a.js", "server_scripts/sub/renamed.js");
        assertEquals("a", files.read("server_scripts/sub/renamed.js"));

        assertEquals(400, status(() -> files.move("server_scripts", "server_scripts/sub/inner")));
        files.move("server_scripts/sub", "moved");
        assertEquals("a", files.read("moved/renamed.js"));
    }

    @Test
    void deleteMovesIntoTheTrashOutsideKubeJs() throws IOException {
        files.write("server_scripts/old.js", "old".getBytes(StandardCharsets.UTF_8));
        files.delete("server_scripts");

        assertFalse(Files.exists(root.resolve("server_scripts")));
        try (Stream<Path> walk = Files.walk(trash)) {
            List<Path> trashed = walk.filter(path -> path.endsWith("server_scripts/old.js")).toList();
            assertEquals(1, trashed.size());
            assertEquals("old", Files.readString(trashed.get(0)));
            assertFalse(trashed.get(0).startsWith(root));
        }
        assertEquals(404, status(() -> files.delete("server_scripts")));
    }
}
