package net.bananemdnsa.kjslab.web;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Everything the editor may touch, confined to the kubejs/ folder. Paths from the browser are
 * relative to that folder and use forward slashes.
 */
public final class KubeJsFiles {
    public static final int MAX_FILE_BYTES = 2 * 1024 * 1024;
    /** Pictures and sounds under assets/: a music disc's song is often a few megabytes. */
    public static final int MAX_ASSET_BYTES = 8 * 1024 * 1024;
    private static final int MAX_ENTRIES = 10_000;
    // Text files only: the editor has nothing useful to show for a texture or a sound.
    private static final Set<String> EDITABLE = Set.of("js", "json", "txt", "md", "mcmeta", "properties");
    // Pictures and sounds under assets/, read and written as bytes (texture editor, sound form).
    private static final Set<String> ASSETS = Set.of("png", "ogg");
    /** Largest texture side; 1024 leaves room for animated strips of 16 px frames, too. */
    static final int MAX_TEXTURE_SIDE = 1024;
    private static final Pattern TRASH_ID = Pattern.compile("\\d{8}-\\d{6}-\\d{3}(-\\d+)?");
    // Inside each trash folder: the deleted item below CONTENT, its original path in PATH_FILE.
    private static final String CONTENT = "content";
    private static final String PATH_FILE = "path.txt";

    private final Path root;
    private final Path trash;
    private final FileHistory history;
    private final Clock clock;

    /**
     * @param trash   where deleted files go. It must lie outside {@code root}, or KubeJS would keep
     *                loading the scripts that were just deleted.
     * @param history where earlier versions of saved files go, also outside {@code root}.
     */
    public KubeJsFiles(Path root, Path trash, Path history, Clock clock) {
        this(root, trash, history, clock, FileHistory.KEEP_AT_LEAST, FileHistory.KEEP_FOR);
    }

    /**
     * @param keepVersions versions kept per file no matter how old
     * @param keepFor      versions younger than this are kept no matter how many
     */
    public KubeJsFiles(Path root, Path trash, Path history, Clock clock, int keepVersions, Duration keepFor) {
        this.root = root.toAbsolutePath().normalize();
        this.trash = trash.toAbsolutePath().normalize();
        this.history = new FileHistory(history, clock, keepVersions, keepFor);
        this.clock = clock;
    }

    /**
     * Removes trash entries deleted longer ago than {@code age} for good. Folders not named like a
     * trash entry are left alone.
     *
     * @return how many were removed
     */
    public int emptyTrashOlderThan(Duration age) throws IOException {
        if (!Files.isDirectory(trash)) {
            return 0;
        }
        long cutoff = clock.millis() - age.toMillis();
        int removed = 0;
        try (Stream<Path> folders = Files.list(trash)) {
            for (Path folder : folders.toList()) {
                String id = folder.getFileName().toString();
                if (TRASH_ID.matcher(id).matches() && stampTime(id) < cutoff) {
                    deleteTree(folder);
                    removed++;
                }
            }
        }
        return removed;
    }

    public KubeJsFiles(Path root, Path trash, Path history) {
        this(root, trash, history, Clock.systemDefaultZone());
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

    /** What the browser sends as the expected hash of a file that must not exist yet. */
    public static final String MISSING = "none";

    /** A file's text and the hash of its bytes, which a later write can be checked against. */
    public record FileContent(String text, String hash) {
    }

    public String read(String relative) throws IOException {
        return readWithHash(relative).text();
    }

    public FileContent readWithHash(String relative) throws IOException {
        Path file = resolveFile(relative);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(404, "No such file: " + relative);
        }
        if (Files.size(file) > MAX_FILE_BYTES) {
            throw new HttpError(413, "File too large: " + relative);
        }
        byte[] bytes = Files.readAllBytes(file);
        return new FileContent(new String(bytes, StandardCharsets.UTF_8), hash(bytes));
    }

    /**
     * The current hash of each file, or {@link #MISSING} for one that is gone. Lets the browser
     * notice files another editor changed while they were open.
     */
    public Map<String, String> hashes(List<String> paths) throws IOException {
        Map<String, String> result = new LinkedHashMap<>();
        for (String relative : paths) {
            result.put(relative, currentHash(resolveFile(relative)));
        }
        return result;
    }

    public String write(String relative, byte[] content) throws IOException {
        return write(relative, content, null);
    }

    /**
     * Saves a file.
     *
     * @param expected the hash the file had when the browser read it, {@link #MISSING} if it must
     *                 not exist, or null to write without checking
     * @return the hash of the new content
     * @throws HttpError 412 if the file on disk no longer matches {@code expected}
     */
    public synchronized String write(String relative, byte[] content, String expected) throws IOException {
        return writeResolved(resolveFile(relative), relative, content, expected);
    }

    /** The bytes of a picture or sound under assets/. */
    public byte[] readAsset(String relative) throws IOException {
        Path file = resolveAsset(relative);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(404, "No such file: " + relative);
        }
        if (Files.size(file) > MAX_ASSET_BYTES) {
            throw new HttpError(413, "File too large: " + relative);
        }
        return Files.readAllBytes(file);
    }

    /**
     * Saves a picture under assets/, keeping the previous one in the history like a script.
     *
     * @throws HttpError 400 if the bytes are not a PNG of a sensible size
     */
    public synchronized String writeAsset(String relative, byte[] content) throws IOException {
        Path file = resolveAsset(relative);
        if (file.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".ogg")) {
            checkSound(content);
        } else {
            checkPicture(content);
        }
        return writeResolved(file, relative, content, null);
    }

    /** Minecraft plays Ogg Vorbis only; an Ogg file starts with "OggS". */
    static void checkSound(byte[] content) {
        if (content.length > MAX_ASSET_BYTES) {
            throw new HttpError(413, "Sound too large");
        }
        if (content.length < 4 || content[0] != 'O' || content[1] != 'g' || content[2] != 'g' || content[3] != 'S') {
            throw new HttpError(400, "Not an Ogg sound");
        }
    }

    static void checkPicture(byte[] content) throws IOException {
        if (content.length > MAX_FILE_BYTES) {
            throw new HttpError(413, "Picture too large");
        }
        // The size comes from the header first: a small PNG can claim a huge picture, and decoding
        // that would fill the server's memory.
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
            Iterator<ImageReader> readers = in == null ? null : ImageIO.getImageReaders(in);
            if (readers == null || !readers.hasNext()) {
                throw new HttpError(400, "Not a PNG picture");
            }
            ImageReader reader = readers.next();
            if (!reader.getFormatName().equalsIgnoreCase("png")) {
                throw new HttpError(400, "Not a PNG picture");
            }
            try {
                reader.setInput(in, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width > MAX_TEXTURE_SIDE || height > MAX_TEXTURE_SIDE * 8) {
                    throw new HttpError(400, "Picture too large: " + width + "x" + height);
                }
                if (reader.read(0) == null) {
                    throw new HttpError(400, "Not a PNG picture");
                }
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException e) {
            if (e instanceof HttpError error) {
                throw error;
            }
            throw new HttpError(400, "Not a PNG picture");
        }
    }

    private String writeResolved(Path file, String relative, byte[] content, String expected) throws IOException {
        if (Files.isDirectory(file)) {
            throw new HttpError(409, "Is a folder: " + relative);
        }
        if (expected != null && !expected.equals(currentHash(file))) {
            throw new HttpError(412, "Changed on disk: " + relative);
        }
        if (Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            byte[] previous = Files.readAllBytes(file);
            if (Arrays.equals(previous, content)) {
                return hash(content);
            }
            history.record(relative(file), previous);
        }
        Files.createDirectories(file.getParent());
        // Written next to the target and moved over it, so a crash never leaves half a script.
        Path temp = file.resolveSibling(file.getFileName() + ".kjslab-tmp");
        Files.write(temp, content);
        Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        return hash(content);
    }

    private static String currentHash(Path file) throws IOException {
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            return MISSING;
        }
        return hash(Files.readAllBytes(file));
    }

    static String hash(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // Every Java runtime ships SHA-256.
        }
    }

    /** Creates an empty file. Unlike {@link #write}, it refuses to touch one that exists. */
    public void createFile(String relative) throws IOException {
        createFile(relative, new byte[0]);
    }

    /** Creates a file with a first content, e.g. from a template. Never touches one that exists. */
    public void createFile(String relative, byte[] content) throws IOException {
        Path file = resolveFile(relative);
        Files.createDirectories(file.getParent());
        try {
            Files.createFile(file);
        } catch (FileAlreadyExistsException e) {
            throw new HttpError(409, "Already exists: " + relative);
        }
        if (content.length > 0) {
            Files.write(file, content);
        }
    }

    /**
     * One hit of a search.
     *
     * @param line   starting at 1
     * @param column starting at 1, in the line as given in {@code text}
     * @param text   the whole line, cut to {@link #MAX_LINE} characters
     */
    public record Match(String path, int line, int column, int length, String text) {
    }

    /** @param truncated true if the search stopped at its limit */
    public record SearchResult(List<Match> matches, int files, boolean truncated) {
    }

    /** How many times one file was changed by a replace, and its new hash. */
    public record Replaced(String path, int count, String hash) {
    }

    private static final int MAX_LINE = 400;
    /** How long one search or replace may run; a regular expression can take forever on a line. */
    static final long SEARCH_BUDGET_NANOS = 5_000_000_000L;
    /** {@link #SEARCH_BUDGET_NANOS}, shorter in tests. */
    long searchBudgetNanos = SEARCH_BUDGET_NANOS;

    /**
     * Text that stops the regular expression reading it once the time is up. Java's matcher only
     * looks at the text through {@link #charAt}, so this is where it can be stopped.
     */
    private static final class TimedText implements CharSequence {
        private final String text;
        private final long deadline;
        private int reads;

        TimedText(String text, long deadline) {
            this.text = text;
            this.deadline = deadline;
        }

        @Override
        public char charAt(int index) {
            // Counted per read, not per position: backtracking reads the same few characters again and again.
            if ((++reads & 0x3ff) == 0 && System.nanoTime() > deadline) {
                throw new HttpError(400, "The search takes too long. Try a simpler regular expression.");
            }
            return text.charAt(index);
        }

        @Override
        public int length() {
            return text.length();
        }

        @Override
        public CharSequence subSequence(int start, int end) {
            return text.subSequence(start, end);
        }

        @Override
        public String toString() {
            return text;
        }
    }

    /** Every editable file in kubejs/, line by line. Files too big for the editor are skipped. */
    public SearchResult search(Pattern pattern, int maxMatches) throws IOException {
        List<Match> matches = new ArrayList<>();
        int files = 0;
        long deadline = System.nanoTime() + searchBudgetNanos;
        for (Entry entry : list()) {
            if (entry.dir() || !isEditable(entry.path())) {
                continue;
            }
            Path file = root.resolve(entry.path());
            if (Files.size(file) > MAX_FILE_BYTES) {
                continue;
            }
            String[] lines = Files.readString(file, StandardCharsets.UTF_8).split("\\R", -1);
            boolean hit = false;
            for (int i = 0; i < lines.length; i++) {
                Matcher matcher = pattern.matcher(new TimedText(lines[i], deadline));
                while (matcher.find()) {
                    if (matcher.end() == matcher.start()) {
                        break; // An empty match (e.g. "a*") would repeat forever.
                    }
                    hit = true;
                    String line = lines[i].length() > MAX_LINE ? lines[i].substring(0, MAX_LINE) : lines[i];
                    matches.add(new Match(entry.path(), i + 1, matcher.start() + 1, matcher.end() - matcher.start(), line));
                    if (matches.size() >= maxMatches) {
                        return new SearchResult(matches, files + 1, true);
                    }
                }
            }
            if (hit) {
                files++;
            }
        }
        return new SearchResult(matches, files, false);
    }

    /**
     * Replaces every match in the given files, each saved like a normal edit (with a version in
     * its history). Files without a match are left as they are.
     *
     * @param replacement already in Java's replacement syntax ($1 for groups)
     */
    public List<Replaced> replace(Pattern pattern, String replacement, List<String> paths) throws IOException {
        long deadline = System.nanoTime() + searchBudgetNanos;
        // Everything is worked out before anything is written, so running out of time changes nothing.
        Map<String, String> results = new LinkedHashMap<>();
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String relative : paths) {
            String before = read(relative);
            StringBuilder after = new StringBuilder();
            int count = 0;
            // Line by line, so a replace changes exactly what the search showed.
            String[] lines = before.split("(?<=\\R)", -1);
            for (String line : lines) {
                Matcher matcher = pattern.matcher(new TimedText(line, deadline));
                StringBuilder replaced = new StringBuilder();
                while (matcher.find()) {
                    if (matcher.end() == matcher.start()) {
                        break;
                    }
                    matcher.appendReplacement(replaced, replacement);
                    count++;
                }
                matcher.appendTail(replaced);
                after.append(replaced);
            }
            if (count > 0) {
                results.put(relative, after.toString());
                counts.put(relative, count);
            }
        }
        List<Replaced> done = new ArrayList<>();
        for (Map.Entry<String, String> result : results.entrySet()) {
            String hash = write(result.getKey(), result.getValue().getBytes(StandardCharsets.UTF_8));
            done.add(new Replaced(result.getKey(), counts.get(result.getKey()), hash));
        }
        return done;
    }

    static boolean isEditable(String path) {
        int dot = path.lastIndexOf('.');
        return dot >= 0 && EDITABLE.contains(path.substring(dot + 1).toLowerCase(Locale.ROOT));
    }

    public void createFolder(String relative) throws IOException {
        Path folder = resolve(relative);
        if (Files.exists(folder, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(409, "Already exists: " + relative);
        }
        Files.createDirectories(folder);
    }

    /** Renames or moves a file or a folder with everything in it. Never replaces a target. */
    public void move(String from, String to) throws IOException {
        Path source = resolve(from);
        if (!Files.exists(source, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(404, "No such file or folder: " + from);
        }
        boolean dir = Files.isDirectory(source, LinkOption.NOFOLLOW_LINKS);
        // A file keeps an editable type, or the editor could rename it into something it can no
        // longer open or rename back.
        Path target = dir ? resolve(to) : resolveFile(to);
        if (dir && target.startsWith(source)) {
            throw new HttpError(400, "A folder cannot move into itself: " + to);
        }
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(409, "Already exists: " + to);
        }
        Files.createDirectories(target.getParent());
        Files.move(source, target);
        history.move(relative(source), relative(target));
    }

    /**
     * Moves a file or folder into the trash, under a folder named after the current time. Its
     * history stays where it is, so it is there again once the file is restored.
     */
    public void delete(String relative) throws IOException {
        Path source = resolve(relative);
        if (!Files.exists(source, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(404, "No such file or folder: " + relative);
        }
        String stamp = LocalDateTime.now(clock).format(FileHistory.STAMP);
        Path folder = trash.resolve(stamp);
        for (int n = 1; Files.exists(folder, LinkOption.NOFOLLOW_LINKS); n++) {
            folder = trash.resolve(stamp + "-" + n);
        }
        Path target = folder.resolve(CONTENT).resolve(root.relativize(source));
        Files.createDirectories(target.getParent());
        Files.writeString(folder.resolve(PATH_FILE), relative(source), StandardCharsets.UTF_8);
        try {
            Files.move(source, target, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            // The trash may sit on another drive than kubejs/ if either is a link; a plain move
            // still works there for files, and for folders gives a clear error.
            Files.move(source, target);
        }
    }

    /** @param time epoch milliseconds of the deletion */
    public record TrashEntry(String id, String path, boolean dir, long time) {
    }

    /** Newest first. Trash folders without a recorded path (older ones, or emptied by hand) are skipped. */
    public List<TrashEntry> listTrash() throws IOException {
        List<TrashEntry> entries = new ArrayList<>();
        if (!Files.isDirectory(trash)) {
            return entries;
        }
        try (Stream<Path> folders = Files.list(trash)) {
            for (Path folder : folders.toList()) {
                String id = folder.getFileName().toString();
                Path pathFile = folder.resolve(PATH_FILE);
                if (!TRASH_ID.matcher(id).matches() || !Files.isRegularFile(pathFile, LinkOption.NOFOLLOW_LINKS)) {
                    continue;
                }
                String original = Files.readString(pathFile, StandardCharsets.UTF_8).trim();
                Path content = folder.resolve(CONTENT);
                Path item = content.resolve(original).normalize();
                if (original.isEmpty() || !item.startsWith(content) || item.equals(content)
                        || !Files.exists(item, LinkOption.NOFOLLOW_LINKS)) {
                    continue;
                }
                entries.add(new TrashEntry(id, original, Files.isDirectory(item, LinkOption.NOFOLLOW_LINKS), stampTime(id)));
            }
        }
        entries.sort(Comparator.comparing(TrashEntry::id).reversed());
        return entries;
    }

    /**
     * Moves an item from the trash back into kubejs/: to {@code to}, or where it was deleted from
     * if that is null. Never replaces anything.
     *
     * @return the path it was restored to
     */
    public String restoreFromTrash(String id, String to) throws IOException {
        if (id == null || !TRASH_ID.matcher(id).matches()) {
            throw new HttpError(400, "Invalid trash entry: " + id);
        }
        TrashEntry entry = trashEntry(id);
        Path folder = trash.resolve(id);
        Path source = folder.resolve(CONTENT).resolve(entry.path()).normalize();
        String destination = to == null || to.isBlank() ? entry.path() : to;
        Path target = entry.dir() ? resolve(destination) : resolveFile(destination);
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(409, "Already exists: " + destination);
        }
        Files.createDirectories(target.getParent());
        Files.move(source, target);
        String restored = relative(target);
        if (!restored.equals(entry.path())) {
            history.move(entry.path(), restored);
        }
        deleteTree(folder);
        return restored;
    }

    public TrashEntry trashEntry(String id) throws IOException {
        if (id == null || !TRASH_ID.matcher(id).matches()) {
            throw new HttpError(400, "Invalid trash entry: " + id);
        }
        return listTrash().stream().filter(e -> e.id().equals(id)).findFirst()
                .orElseThrow(() -> new HttpError(404, "No such trash entry: " + id));
    }

    /**
     * Which write permission a path needs. Decided from the folder it really ends up in on disk,
     * so neither {@code config/../server_scripts} nor a differently cased name on Windows gets
     * past the check.
     */
    public Area area(String relative) throws IOException {
        Path path = resolve(relative);
        Path existing = path;
        while (!Files.exists(existing, LinkOption.NOFOLLOW_LINKS)) {
            existing = existing.getParent();
        }
        Path real = existing.toRealPath().resolve(existing.relativize(path));
        Path inside = root.toRealPath().relativize(real);
        return Area.ofFolder(inside.getNameCount() == 0 ? "" : inside.getName(0).toString());
    }

    public List<FileHistory.Version> versions(String relative) throws IOException {
        return history.list(relative(resolveFile(relative)));
    }

    public String readVersion(String relative, String id) throws IOException {
        return new String(history.read(relative(resolveFile(relative)), id), StandardCharsets.UTF_8);
    }

    private long stampTime(String id) {
        try {
            return LocalDateTime.parse(id.substring(0, 19), FileHistory.STAMP)
                    .atZone(clock.getZone()).toInstant().toEpochMilli();
        } catch (DateTimeParseException e) {
            return 0;
        }
    }

    /** Only used on what is left of a trash folder after its content was moved out. */
    private static void deleteTree(Path folder) throws IOException {
        try (Stream<Path> walk = Files.walk(folder)) {
            for (Path path : walk.sorted(Comparator.reverseOrder()).toList()) {
                Files.delete(path);
            }
        }
    }

    /** A picture or sound the editor can open: a PNG or OGG somewhere below kubejs/assets/. */
    private Path resolveAsset(String relative) throws IOException {
        Path path = resolve(relative);
        String name = path.getFileName().toString();
        int dot = name.lastIndexOf('.');
        Path inside = root.relativize(path);
        if (dot < 0 || !ASSETS.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT))
                || inside.getNameCount() < 2 || !inside.getName(0).toString().equalsIgnoreCase("assets")) {
            throw new HttpError(415, "Not a picture or sound under assets/: " + relative);
        }
        return path;
    }

    /** A file the editor can open: inside kubejs/ and of an editable type. */
    private Path resolveFile(String relative) throws IOException {
        Path path = resolve(relative);
        String name = path.getFileName().toString();
        int dot = name.lastIndexOf('.');
        if (dot < 0 || !EDITABLE.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT))) {
            throw new HttpError(415, "Not an editable file type: " + relative);
        }
        return path;
    }

    /** Any path inside kubejs/, never kubejs/ itself. */
    private Path resolve(String relative) throws IOException {
        if (relative == null || relative.isBlank()) {
            throw new HttpError(400, "Missing path");
        }
        Path path;
        try {
            path = root.resolve(relative).normalize();
        } catch (InvalidPathException e) {
            throw new HttpError(400, "Invalid name: " + relative);
        }
        if (!path.startsWith(root) || path.equals(root)) {
            throw new HttpError(403, "Outside kubejs/: " + relative);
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
        // New names must work on every system a pack goes to. Old files keep working, so they can be
        // opened, renamed or deleted.
        if (!existing.equals(path)) {
            for (Path part : root.relativize(path)) {
                if (!portable(part.toString())) {
                    throw new HttpError(400, "Invalid name: " + relative);
                }
            }
        }
        return path;
    }

    /** Windows devices like CON or com1.js, characters Windows forbids, a trailing dot or space. */
    private static final Pattern WINDOWS_DEVICE = Pattern.compile("(?i)(con|prn|aux|nul|com[1-9]|lpt[1-9])(\\..*)?");

    static boolean portable(String name) {
        if (name.isEmpty() || name.endsWith(".") || name.endsWith(" ") || WINDOWS_DEVICE.matcher(name).matches()) {
            return false;
        }
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            if (c < 32 || "<>:\"|?*\\".indexOf(c) >= 0) {
                return false;
            }
        }
        return true;
    }

    private String relative(Path path) {
        return root.relativize(path).toString().replace('\\', '/');
    }
}
