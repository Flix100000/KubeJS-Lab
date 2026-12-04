package net.bananemdnsa.kjslab.web;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GameFilesTest {
    @TempDir
    Path game;

    private void write(String path, String text) throws IOException {
        Path file = game.resolve(path);
        Files.createDirectories(file.getParent());
        Files.writeString(file, text);
    }

    @Test
    void listsConfigsAndLogsOnly() throws IOException {
        write("config/create-common.toml", "a = 1");
        write("config/sub/other.json", "{}");
        write("logs/latest.log", "hello");
        write("server.properties", "rcon.password=secret");
        write("mods/some.jar", "x");
        write("config/binary.dat", "x");
        List<String> paths = new GameFiles(game).list().stream().map(GameFiles.Entry::path).toList();
        assertEquals(List.of("config/create-common.toml", "config/sub/other.json", "logs/latest.log"), paths);
    }

    @Test
    void readsAFile() throws IOException {
        write("config/x.toml", "key = 5\n");
        GameFiles.Content content = new GameFiles(game).read("config/x.toml");
        assertEquals("key = 5\n", content.text());
        assertFalse(content.cut());
    }

    @Test
    void givesTheEndOfALargeFileOnWholeLines() throws IOException {
        StringBuilder log = new StringBuilder();
        for (int i = 0; i < 100_000; i++) {
            log.append("line number ").append(i).append('\n');
        }
        write("logs/latest.log", log.toString());
        GameFiles.Content content = new GameFiles(game).read("logs/latest.log");
        assertTrue(content.cut());
        assertTrue(content.text().length() <= GameFiles.MAX_BYTES);
        assertTrue(content.text().startsWith("line number "));
        assertTrue(content.text().endsWith("line number 99999\n"));
    }

    @Test
    void refusesWhatIsNotAllowed() throws IOException {
        write("server.properties", "rcon.password=secret");
        write("config/.hidden.toml", "x");
        write("config/run.sh", "x");
        GameFiles files = new GameFiles(game);
        for (String path : new String[] {"server.properties", "config/../server.properties", "config/.hidden.toml", "config/run.sh",
                "../outside.toml", "config\\x.toml", "/etc/passwd", "kubejs/server_scripts/a.js", ""}) {
            HttpError error = assertThrows(HttpError.class, () -> files.read(path), path);
            assertEquals(403, error.status, path);
        }
    }

    @Test
    void missingFileIsNotFound() {
        HttpError error = assertThrows(HttpError.class, () -> new GameFiles(game).read("config/nothing.toml"));
        assertEquals(404, error.status);
    }

    @Test
    void doesNotKnowUtf8Problems() throws IOException {
        Files.createDirectories(game.resolve("config"));
        Files.write(game.resolve("config/umlaut.toml"), "name = \"Größe\"\n".getBytes(StandardCharsets.UTF_8));
        assertEquals("name = \"Größe\"\n", new GameFiles(game).read("config/umlaut.toml").text());
    }

    @Test
    void aLogInTheWindowsCodePageIsReadWithoutBrokenCharacters() throws IOException {
        Files.createDirectories(game.resolve("logs"));
        // "Found 2 097 recipes" with a no-break space as a German Windows JVM writes it: one byte 0xA0.
        Files.write(game.resolve("logs/latest.log"), new byte[] {'2', (byte) 0xA0, '0', '9', '7', '\n'});
        assertEquals("2\u00A0097\n", new GameFiles(game).read("logs/latest.log").text());
    }
}
