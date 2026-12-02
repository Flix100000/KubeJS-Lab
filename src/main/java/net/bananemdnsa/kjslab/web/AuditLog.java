package net.bananemdnsa.kjslab.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * A plain text file with one line per change made through the editor, and per refused attempt.
 * Lets a server owner see who changed which script.
 */
public final class AuditLog {
    private static final Logger LOGGER = LoggerFactory.getLogger(AuditLog.class);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    /** One line of the log: when, who, what, and the paths or other detail. */
    public record Entry(String time, String who, String player, String action, String detail) {
    }

    private static final Pattern LINE = Pattern.compile("^(\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d) (.+?) \\((console|[0-9a-fA-F-]{36})\\) (.*)$");
    /** Actions made of several words; every other action is its first word. */
    private static final Set<String> LONG_ACTIONS = Set.of("open web", "reload scripts", "read game file");

    private final Path file;
    private final Clock clock;
    /** Past this size the log moves to audit.log.1; 0 = it grows forever. */
    private final long maxBytes;

    public AuditLog(Path file, Clock clock) {
        this(file, clock, 0);
    }

    public AuditLog(Path file, Clock clock, long maxBytes) {
        this.file = file;
        this.clock = clock;
        this.maxBytes = maxBytes;
    }

    /** The newest {@code limit} entries, oldest first; lines that are not entries are skipped. */
    public synchronized List<Entry> recent(int limit) throws IOException {
        List<String> lines = new ArrayList<>();
        Path older = file.resolveSibling(file.getFileName() + ".1");
        if (Files.isRegularFile(older)) {
            lines.addAll(Files.readAllLines(older, StandardCharsets.UTF_8));
        }
        if (Files.isRegularFile(file)) {
            lines.addAll(Files.readAllLines(file, StandardCharsets.UTF_8));
        }
        List<Entry> out = new ArrayList<>();
        for (int i = Math.max(0, lines.size() - limit * 2); i < lines.size(); i++) {
            Entry entry = parse(lines.get(i));
            if (entry != null) {
                out.add(entry);
            }
        }
        return out.size() > limit ? new ArrayList<>(out.subList(out.size() - limit, out.size())) : out;
    }

    static Entry parse(String line) {
        Matcher m = LINE.matcher(line);
        if (!m.matches()) {
            return null;
        }
        String rest = m.group(4);
        String action = rest;
        String detail = "";
        boolean multiWord = false;
        for (String known : LONG_ACTIONS) {
            if (rest.equals(known) || rest.startsWith(known + " ")) {
                action = known;
                detail = rest.substring(known.length()).trim();
                multiWord = true;
                break;
            }
        }
        if (!multiWord) {
            int space = rest.indexOf(' ');
            if (space > 0) {
                action = rest.substring(0, space);
                detail = rest.substring(space + 1).trim();
            }
        }
        return new Entry(m.group(1), m.group(2), m.group(3), action, detail);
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
            if (maxBytes > 0 && Files.isRegularFile(file) && Files.size(file) >= maxBytes) {
                Files.move(file, file.resolveSibling(file.getFileName() + ".1"), StandardCopyOption.REPLACE_EXISTING);
            }
            Files.writeString(file, line, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException e) {
            // A missing log line must not undo or block the change itself, but it must not vanish.
            LOGGER.error("Could not write the KubeJS Lab audit log: {}", line.trim(), e);
        }
    }
}
