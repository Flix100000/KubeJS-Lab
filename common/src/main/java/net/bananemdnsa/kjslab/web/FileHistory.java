package net.bananemdnsa.kjslab.web;

import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Earlier versions of the files in kubejs/. The folder mirrors kubejs/: the versions of
 * {@code server_scripts/recipes.js} live in {@code history/server_scripts/recipes.js/}, one file per
 * version, named after the time it was replaced. Paths handed in are already checked by
 * {@link KubeJsFiles} and relative to kubejs/.
 */
final class FileHistory {
    /** Kept no matter how old they are. */
    static final int KEEP_AT_LEAST = 20;
    /** Everything younger than this is kept no matter how many there are. */
    static final Duration KEEP_FOR = Duration.ofDays(30);

    static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss-SSS");
    private static final int STAMP_LENGTH = 19;
    // A suffix only when two versions share a millisecond. No editable file can be named like
    // this (it has no extension), so a version never clashes with a file's own history folder.
    private static final Pattern ID = Pattern.compile("\\d{8}-\\d{6}-\\d{3}(-\\d+)?");

    private final Path dir;
    private final Clock clock;
    private final int keepAtLeast;
    private final Duration keepFor;

    FileHistory(Path dir, Clock clock) {
        this(dir, clock, KEEP_AT_LEAST, KEEP_FOR);
    }

    /** With other limits than the defaults, from the config. */
    FileHistory(Path dir, Clock clock, int keepAtLeast, Duration keepFor) {
        this.dir = dir.toAbsolutePath().normalize();
        this.clock = clock;
        this.keepAtLeast = keepAtLeast;
        this.keepFor = keepFor;
    }

    /** @param time epoch milliseconds when this version was replaced */
    record Version(String id, long time, long size) {
    }

    /**
     * Keeps {@code previous} as a version of the file, unless it is the same as the newest one
     * already kept, then drops versions past the retention limits.
     */
    void record(String relative, byte[] previous) throws IOException {
        Path folder = dir.resolve(relative);
        List<Path> versions = versionFiles(folder);
        if (!versions.isEmpty() && Arrays.equals(Files.readAllBytes(versions.get(0)), previous)) {
            return;
        }
        Files.createDirectories(folder);
        String stamp = LocalDateTime.now(clock).format(STAMP);
        Path target = folder.resolve(stamp);
        for (int n = 1; Files.exists(target, LinkOption.NOFOLLOW_LINKS); n++) {
            target = folder.resolve(stamp + "-" + n);
        }
        Files.write(target, previous);
        prune(folder);
    }

    /** Newest first. Empty for a file that was never saved over. */
    List<Version> list(String relative) throws IOException {
        List<Version> result = new ArrayList<>();
        for (Path file : versionFiles(dir.resolve(relative))) {
            String id = file.getFileName().toString();
            result.add(new Version(id, time(id), Files.size(file)));
        }
        return result;
    }

    byte[] read(String relative, String id) throws IOException {
        if (id == null || !ID.matcher(id).matches()) {
            throw new HttpError(400, "Invalid version: " + id);
        }
        Path file = dir.resolve(relative).resolve(id);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            throw new HttpError(404, "No such version: " + id);
        }
        return Files.readAllBytes(file);
    }

    /** Lets the history follow a renamed or moved file or folder. */
    void move(String from, String to) throws IOException {
        Path source = dir.resolve(from);
        if (Files.isDirectory(source, LinkOption.NOFOLLOW_LINKS)) {
            merge(source, dir.resolve(to));
        }
    }

    /**
     * Moves {@code source} to {@code target}. If the target exists (history left behind by a
     * deleted file of the same name), the two folders are merged. On the rare clash of two version
     * names the source copy stays where it was rather than being lost.
     */
    private static void merge(Path source, Path target) throws IOException {
        if (!Files.exists(target, LinkOption.NOFOLLOW_LINKS)) {
            Files.createDirectories(target.getParent());
            Files.move(source, target);
            return;
        }
        if (!Files.isDirectory(source, LinkOption.NOFOLLOW_LINKS) || !Files.isDirectory(target, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        try (DirectoryStream<Path> children = Files.newDirectoryStream(source)) {
            for (Path child : children) {
                merge(child, target.resolve(child.getFileName().toString()));
            }
        }
        try (DirectoryStream<Path> rest = Files.newDirectoryStream(source)) {
            if (!rest.iterator().hasNext()) {
                Files.delete(source);
            }
        }
    }

    private void prune(Path folder) throws IOException {
        long cutoff = clock.millis() - keepFor.toMillis();
        List<Path> versions = versionFiles(folder);
        for (int i = keepAtLeast; i < versions.size(); i++) {
            Path version = versions.get(i);
            if (time(version.getFileName().toString()) < cutoff) {
                Files.delete(version);
            }
        }
    }

    /** The version files directly in a file's history folder, newest first. */
    private static List<Path> versionFiles(Path folder) throws IOException {
        if (!Files.isDirectory(folder, LinkOption.NOFOLLOW_LINKS)) {
            return List.of();
        }
        List<Path> versions = new ArrayList<>();
        try (DirectoryStream<Path> children = Files.newDirectoryStream(folder)) {
            for (Path child : children) {
                if (ID.matcher(child.getFileName().toString()).matches()
                        && Files.isRegularFile(child, LinkOption.NOFOLLOW_LINKS)) {
                    versions.add(child);
                }
            }
        }
        versions.sort(Comparator.comparing(FileHistory::sortKey).reversed());
        return versions;
    }

    /** Stamp first, then the clash counter as a number, so "-10" sorts after "-9". */
    private static String sortKey(Path version) {
        String id = version.getFileName().toString();
        int n = id.length() > STAMP_LENGTH ? Integer.parseInt(id.substring(STAMP_LENGTH + 1)) : 0;
        return id.substring(0, STAMP_LENGTH) + String.format("%06d", n);
    }

    private long time(String id) {
        try {
            return LocalDateTime.parse(id.substring(0, STAMP_LENGTH), STAMP)
                    .atZone(clock.getZone()).toInstant().toEpochMilli();
        } catch (DateTimeParseException e) {
            return 0;
        }
    }
}
