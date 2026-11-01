package net.bananemdnsa.kjseditor.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Stream;

/**
 * Everything the editor may touch, confined to the kubejs/ folder. Paths from the browser are
 * relative to that folder and use forward slashes.
 */
public final class KubeJsFiles {
    static final int MAX_FILE_BYTES = 2 * 1024 * 1024;
    private static final int MAX_ENTRIES = 10_000;
    // Text files only: the editor has nothing useful to show for a texture or a sound.
    private static final Set<String> EDITABLE = Set.of("js", "json", "txt", "md");

    private final Path root;

    public KubeJsFiles(Path root) {
        this.root = root.toAbsolutePath().normalize();
    }

    public record Entry(String path, boolean dir) {
    }

    public List<Entry> list() throws IOException {
        Files.createDirectories(root);
        List<Entry> entries = new ArrayList<>();
        // walk() does not follow links, so a link out of kubejs/ is listed but never entered.
        try (Stream<Path> walk = Files.walk(root)) {
            walk.filter(path -> !path.equals(root))
                    .filter(path -> !Files.isSymbolicLink(path))
                    .limit(MAX_ENTRIES)
                    .forEach(path -> entries.add(new Entry(relative(path), Files.isDirectory(path))));
        }
        return entries;
    }

    public String read(String relative) throws IOException {
        Path file = resolve(relative);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(404, "No such file: " + relative);
        }
        if (Files.size(file) > MAX_FILE_BYTES) {
            throw new HttpError(413, "File too large: " + relative);
        }
        return Files.readString(file, StandardCharsets.UTF_8);
    }

    public void write(String relative, byte[] content) throws IOException {
        Path file = resolve(relative);
        if (Files.isDirectory(file)) {
            throw new HttpError(409, "Is a folder: " + relative);
        }
        Files.createDirectories(file.getParent());
        // Written next to the target and moved over it, so a crash never leaves half a script.
        Path temp = file.resolveSibling(file.getFileName() + ".kjseditor-tmp");
        Files.write(temp, content);
        Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    }

    private Path resolve(String relative) throws IOException {
        if (relative == null || relative.isBlank()) {
            throw new HttpError(400, "Missing path");
        }
        Path path = root.resolve(relative).normalize();
        if (!path.startsWith(root) || path.equals(root)) {
            throw new HttpError(403, "Outside kubejs/: " + relative);
        }
        String name = path.getFileName().toString();
        int dot = name.lastIndexOf('.');
        if (dot < 0 || !EDITABLE.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT))) {
            throw new HttpError(415, "Not an editable file type: " + relative);
        }
        // normalize() only looks at the text. A linked folder inside kubejs/ could still lead out,
        // so the nearest part that exists is checked on disk as well. kubejs/ itself may be a link.
        Files.createDirectories(root);
        Path existing = path;
        while (!Files.exists(existing, LinkOption.NOFOLLOW_LINKS)) {
            existing = existing.getParent();
        }
        if (!existing.toRealPath().startsWith(root.toRealPath())) {
            throw new HttpError(403, "Outside kubejs/: " + relative);
        }
        return path;
    }

    private String relative(Path path) {
        return root.relativize(path).toString().replace('\\', '/');
    }
}
