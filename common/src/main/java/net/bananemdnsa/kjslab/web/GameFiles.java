package net.bananemdnsa.kjslab.web;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Stream;

/**
 * Read-only access to the game's own text files that people look things up in: the configs of
 * mods and the logs. Nothing here can be written, nothing outside the game folder or beyond the
 * few allowed folders can be read, and only text-like files.
 */
public final class GameFiles {
    /** Folders under the game folder, and how deep to look. */
    private static final List<String> FOLDERS = List.of("config", "defaultconfigs", "logs", "crash-reports");
    private static final Set<String> EXTENSIONS = Set.of("toml", "json", "json5", "cfg", "conf", "properties", "txt", "yaml", "yml",
            "snbt", "ini", "xml", "log", "lang");
    private static final int MAX_DEPTH = 6;
    private static final int MAX_FILES = 3000;
    /** A file is read up to this size; a longer one gives its end (what a log is read for). */
    public static final long MAX_BYTES = 1_000_000;

    public record Entry(String path, long size, long modified) {
    }

    /** What a read gave: the text and whether the beginning was left out. */
    public record Content(String text, boolean cut) {
    }

    private final Path root;

    public GameFiles(Path gameDir) {
        this.root = gameDir.toAbsolutePath().normalize();
    }

    /** The readable files, folder by folder, newest logs first within logs. */
    public List<Entry> list() throws IOException {
        List<Entry> out = new ArrayList<>();
        for (String folder : FOLDERS) {
            Path dir = root.resolve(folder);
            if (!Files.isDirectory(dir)) {
                continue;
            }
            try (Stream<Path> walk = Files.walk(dir, MAX_DEPTH)) {
                walk.filter(Files::isRegularFile).forEach(file -> {
                    String relative = relative(file);
                    if (out.size() < MAX_FILES && allowed(relative) && !escapes(file)) {
                        try {
                            out.add(new Entry(relative, Files.size(file), Files.getLastModifiedTime(file).toMillis()));
                        } catch (IOException e) {
                            // Gone while listing: leave it out.
                        }
                    }
                });
            }
        }
        out.sort((a, b) -> a.path().compareToIgnoreCase(b.path()));
        return out;
    }

    /** The text of one file; the end of it when it is larger than {@link #MAX_BYTES}. */
    public Content read(String path) throws IOException {
        Path file = resolve(path);
        long size = Files.size(file);
        long skip = Math.max(0, size - MAX_BYTES);
        byte[] bytes = new byte[(int) (size - skip)];
        try (RandomAccessFile in = new RandomAccessFile(file.toFile(), "r")) {
            in.seek(skip);
            in.readFully(bytes);
        }
        int start = 0;
        if (skip > 0) {
            // Start on a whole line (and so never inside a character).
            while (start < bytes.length && bytes[start] != '\n') start++;
            start = Math.min(bytes.length, start + 1);
        }
        String text = decode(bytes, start);
        return new Content(text, skip > 0);
    }

    /**
     * UTF-8 where the file is UTF-8. Logs on Windows are often written in the system code page
     * instead (a German "2 097" has a byte 0xA0 in it), which UTF-8 would turn into a replacement character.
     */
    static String decode(byte[] bytes, int start) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes, start, bytes.length - start))
                    .toString();
        } catch (CharacterCodingException notUtf8) {
            return new String(bytes, start, bytes.length - start, Charset.forName("windows-1252"));
        }
    }

    private Path resolve(String path) {
        if (path == null || path.isEmpty() || path.contains("\\") || path.contains("\0") || !allowed(path)) {
            throw new HttpError(403, "That file cannot be read here");
        }
        Path file = root.resolve(path).normalize();
        if (!file.startsWith(root) || !Files.isRegularFile(file)) {
            throw new HttpError(404, "No such file");
        }
        if (escapes(file)) {
            throw new HttpError(403, "That file cannot be read here");
        }
        return file;
    }

    /** A link inside an allowed folder that leads out of the game folder. */
    private boolean escapes(Path file) {
        try {
            return !file.toRealPath().startsWith(root.toRealPath());
        } catch (IOException e) {
            return true;
        }
    }

    private String relative(Path file) {
        return root.relativize(file.toAbsolutePath().normalize()).toString().replace(java.io.File.separatorChar, '/');
    }

    /** Whether a path (relative to the game folder, with slashes) may be listed and read. */
    static boolean allowed(String path) {
        String[] parts = path.split("/");
        if (parts.length < 2 || !FOLDERS.contains(parts[0])) {
            return false;
        }
        for (String part : parts) {
            if (part.isEmpty() || part.equals("..") || part.equals(".") || part.startsWith(".")) {
                return false;
            }
        }
        String name = parts[parts.length - 1].toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        return dot > 0 && EXTENSIONS.contains(name.substring(dot + 1));
    }
}
