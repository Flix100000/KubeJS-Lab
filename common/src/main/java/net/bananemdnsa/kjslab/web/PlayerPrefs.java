package net.bananemdnsa.kjslab.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

import com.google.gson.JsonElement;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;

/**
 * Each player's editor settings, kept on the server so they follow the player into any browser.
 * One JSON object per player; the editor decides what is in it, the server only keeps it.
 */
public final class PlayerPrefs {
    /** Far more than the settings need; keeps a broken or hostile client from filling the disk. */
    public static final int MAX_BYTES = 64 * 1024;

    private final Path dir;

    public PlayerPrefs(Path dir) {
        this.dir = dir;
    }

    /** The stored settings as JSON, or "{}" when the player has none yet. */
    public synchronized String read(UUID player) throws IOException {
        Path file = fileOf(player);
        return Files.isRegularFile(file) ? Files.readString(file, StandardCharsets.UTF_8) : "{}";
    }

    /** Replaces the player's settings; only a JSON object up to {@link #MAX_BYTES} is taken. */
    public synchronized void write(UUID player, String json) throws IOException {
        if (json.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new IllegalArgumentException("Settings too large");
        }
        JsonElement parsed;
        try {
            parsed = JsonParser.parseString(json);
        } catch (JsonParseException e) {
            throw new IllegalArgumentException("Invalid JSON");
        }
        if (!parsed.isJsonObject()) {
            throw new IllegalArgumentException("Expected a JSON object");
        }
        Files.createDirectories(dir);
        Path file = fileOf(player);
        Path temp = file.resolveSibling(file.getFileName() + ".tmp");
        Files.writeString(temp, parsed.toString(), StandardCharsets.UTF_8);
        Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    }

    /** The console (a link made on the server console or over RCON) shares one file. */
    private Path fileOf(UUID player) {
        return dir.resolve((player == null ? "console" : player.toString()) + ".json");
    }
}
