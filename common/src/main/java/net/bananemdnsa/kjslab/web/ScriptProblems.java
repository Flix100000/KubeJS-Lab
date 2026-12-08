package net.bananemdnsa.kjslab.web;

import dev.latvian.mods.kubejs.script.ConsoleLine;
import dev.latvian.mods.kubejs.script.ScriptType;
import dev.latvian.mods.kubejs.script.ConsoleLine.SourceLine;
import dev.latvian.mods.kubejs.util.ConsoleJS;

import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.regex.Matcher;

/**
 * The errors and warnings KubeJS collected while loading scripts: the same list its in-game error
 * screen shows. Read straight from KubeJS' consoles, which keep them in thread-safe collections.
 */
public final class ScriptProblems {
    private ScriptProblems() {
    }

    /**
     * @param type     startup, server or client
     * @param severity error or warning
     * @param path     the script relative to kubejs/, or null if it could not be told
     * @param source   where KubeJS says it happened, as it says it ("main.js#4")
     * @param line     starting at 1, 0 if unknown
     * @param time     epoch milliseconds
     */
    public record Problem(String type, String severity, String path, String source, int line, String message, long time) {
    }

    /**
     * @param serverSince server problems older than this (epoch milliseconds) are left out, so a
     *                    reload only shows what it found itself. 0 keeps all.
     */
    public static List<Problem> collect(Path kubejs, long serverSince) {
        Path root = kubejs.toAbsolutePath().normalize();
        List<Problem> problems = new ArrayList<>();
        for (ScriptType type : ScriptType.VALUES) {
            ConsoleJS console = type.console;
            if (console == null) {
                continue;
            }
            long since = type == ScriptType.SERVER ? serverSince : 0;
            add(problems, root, type, console.errors, "error", since);
            add(problems, root, type, console.warnings, "warning", since);
        }
        // Errors first, then by script, then by line.
        problems.sort(Comparator.comparing((Problem p) -> !p.severity().equals("error"))
                .thenComparing(p -> p.path() == null ? "" : p.path())
                .thenComparingInt(Problem::line));
        return problems;
    }

    private static void add(List<Problem> into, Path root, ScriptType type, Collection<ConsoleLine> lines,
                            String severity, long since) {
        for (ConsoleLine line : lines) {
            if (line.timestamp < since) {
                continue;
            }
            SourceLine where = firstKnown(line.sourceLines);
            String path = where == null ? null : scriptPath(root, type, where.source());
            if (path == null && line.externalFile != null) {
                path = inside(root, line.externalFile);
            }
            String source = where == null ? "" : where.toString();
            int lineNumber = where == null ? 0 : Math.max(where.line(), 0);
            if (path == null) {
                // A syntax error: KubeJS names the line's text ("})#3") instead of the script, but the
                // error itself says where it is: "… (server_scripts:broken.js#3)".
                Located found = fromTrace(root, line.stackTrace);
                if (found != null) {
                    path = found.path();
                    source = found.source();
                    lineNumber = found.line();
                }
            }
            into.add(new Problem(type.name.toLowerCase(Locale.ROOT), severity, path, source, lineNumber,
                    line.message, line.timestamp));
        }
    }

    record Located(String path, String source, int line) {}

    private static final Pattern TRACE_PLACE = Pattern.compile("\\(([a-z]+_scripts):([^#()]+)#(\\d+)\\)");

    static Located fromTrace(Path root, List<String> trace) {
        if (trace == null) {
            return null;
        }
        for (String text : trace) {
            Matcher matcher = TRACE_PLACE.matcher(text == null ? "" : text);
            if (!matcher.find()) {
                continue;
            }
            String path;
            try {
                path = inside(root, root.resolve(matcher.group(1)).resolve(matcher.group(2)));
            } catch (RuntimeException notAPath) {
                path = null;
            }
            if (path != null) {
                int line = Integer.parseInt(matcher.group(3));
                return new Located(path, matcher.group(2) + "#" + line, line);
            }
        }
        return null;
    }

    private static SourceLine firstKnown(Collection<SourceLine> sourceLines) {
        if (sourceLines == null) {
            return null;
        }
        for (SourceLine sourceLine : sourceLines) {
            if (sourceLine != null && !sourceLine.source().isEmpty()) {
                return sourceLine;
            }
        }
        return null;
    }

    /** KubeJS names scripts relative to their folder (server_scripts/ and so on). */
    private static String scriptPath(Path root, ScriptType type, String source) {
        if (source == null || source.isBlank() || type.path == null) {
            return null;
        }
        try {
            return inside(root, type.path.resolve(source));
        } catch (RuntimeException e) {
            return null; // Not a path at all, e.g. a source name KubeJS made up.
        }
    }

    private static String inside(Path root, Path file) {
        Path normalized = file.toAbsolutePath().normalize();
        if (!normalized.startsWith(root) || !Files.isRegularFile(normalized, LinkOption.NOFOLLOW_LINKS)) {
            return null;
        }
        return root.relativize(normalized).toString().replace('\\', '/');
    }
}
