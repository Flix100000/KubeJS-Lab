package net.bananemdnsa.kjseditor.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * A plain text file with one line per change made through the editor, and per refused attempt.
 * Lets a server owner see who changed which script.
 */
public final class AuditLog {
    private static final Logger LOGGER = LoggerFactory.getLogger(AuditLog.class);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private final Path file;
    private final Clock clock;

    public AuditLog(Path file, Clock clock) {
        this.file = file;
        this.clock = clock;
    }

    /**
     * @param action what happened, e.g. "write", "move" or "denied"
     * @param detail paths and the like; line breaks are flattened so every entry stays one line
     */
    public synchronized void log(String player, UUID uuid, String action, String detail) {
        String line = LocalDateTime.now(clock).format(TIME) + " " + player + " (" + (uuid == null ? "console" : uuid) + ") " + action
                + (detail == null || detail.isEmpty() ? "" : " " + detail.replaceAll("[\\r\\n]+", " ")) + "\n";
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, line, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException e) {
            // A missing log line must not undo or block the change itself, but it must not vanish.
            LOGGER.error("Could not write the KubeJS Editor audit log: {}", line.trim(), e);
        }
    }
}
