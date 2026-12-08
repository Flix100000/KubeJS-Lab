package net.bananemdnsa.kjslab;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * {@code config/kjslab-common.toml}. Only read by dedicated servers so far.
 *
 * <p>Same file and keys as the NeoForge version. Forge's and NeoForge's config systems do not exist
 * on Fabric, so this reads the few flat values itself: {@code [section]} headers and
 * {@code key = value} lines with strings, numbers and booleans. A missing file, or missing keys,
 * are written back with their defaults and comments.
 */
public final class EditorConfig {
    private static final Map<String, Value<?>> VALUES = new LinkedHashMap<>();
    private static final Map<String, List<String>> SECTION_COMMENTS = new LinkedHashMap<>();

    static {
        SECTION_COMMENTS.put("directWeb", List.of(
                "Lets a dedicated server serve the editor itself, so admins can edit scripts without",
                "starting the game. Players in game do not need this: /kjslab works without it.",
                "Get a link with '/kjslab web' (in game or in the server console).",
                "WARNING: plain HTTP, not encrypted. Keep the default bind address and reach it through",
                "an SSH tunnel, or put an HTTPS reverse proxy in front before opening it to a network."));
        SECTION_COMMENTS.put("files", List.of(
                "Earlier versions of saved files, the trash and the audit log, all under <game>/kjslab/."));
    }

    public static final BooleanValue DIRECT_ENABLED = add(new BooleanValue("directWeb", "enabled", false,
            "Start the direct web server with a dedicated server."));
    public static final StringValue DIRECT_BIND = add(new StringValue("directWeb", "bindAddress", "127.0.0.1",
            "Address to listen on. 127.0.0.1 = only this machine; 0.0.0.0 = every network."));
    public static final IntValue DIRECT_PORT = add(new IntValue("directWeb", "port", 8765, 1, 65535,
            "Port to listen on."));
    public static final StringValue DIRECT_PUBLIC_URL = add(new StringValue("directWeb", "publicUrl", "",
            "How browsers reach it, e.g. https://editor.example.com behind a proxy. Used for the",
            "links, and the only other host name accepted. Empty = http://<bindAddress>:<port>."));
    public static final IntValue HISTORY_KEEP_VERSIONS = add(new IntValue("files", "historyKeepVersions", 20, 1, 10000,
            "Versions kept per file no matter how old they are."));
    public static final IntValue HISTORY_KEEP_DAYS = add(new IntValue("files", "historyKeepDays", 30, 0, 36500,
            "Versions younger than this many days are kept no matter how many there are."));
    public static final IntValue TRASH_KEEP_DAYS = add(new IntValue("files", "trashKeepDays", 0, 0, 36500,
            "Deleted files older than this many days are removed for good at server start. 0 = never."));
    public static final IntValue AUDIT_MAX_KB = add(new IntValue("files", "auditMaxKb", 1024, 0, 1048576,
            "When audit.log grows past this size (KiB), it becomes audit.log.1 and a new one starts. 0 = never."));

    private EditorConfig() {
    }

    /** A config value, or its default while the config is not loaded (e.g. in tests). */
    public static int intOr(IntValue value) {
        return value.get();
    }

    /** Reads {@code kjslab-common.toml} from the config folder and writes back what is missing. */
    public static synchronized void load(Path configDir) {
        Path file = configDir.resolve(KjsLab.MOD_ID + "-common.toml");
        Map<String, String> found = new HashMap<>();
        if (Files.exists(file)) {
            try {
                found = parse(Files.readAllLines(file, StandardCharsets.UTF_8));
            } catch (IOException e) {
                KjsLab.LOGGER.error("Could not read {}, using the defaults", file, e);
            }
        }
        boolean complete = true;
        for (Value<?> value : VALUES.values()) {
            String raw = found.get(value.path());
            if (raw == null) {
                complete = false;
                value.reset();
            } else if (!value.read(raw)) {
                KjsLab.LOGGER.warn("{}: {} = {} is not valid, using {}", file.getFileName(), value.path(), raw, value.defaultText());
                value.reset();
            }
        }
        if (!complete) {
            try {
                Files.createDirectories(configDir);
                Files.writeString(file, render(), StandardCharsets.UTF_8);
            } catch (IOException e) {
                KjsLab.LOGGER.error("Could not write {}", file, e);
            }
        }
    }

    /** {@code section.key} to the raw value text, quotes still on strings. */
    static Map<String, String> parse(List<String> lines) {
        Map<String, String> values = new HashMap<>();
        String section = "";
        for (String raw : lines) {
            String line = stripComment(raw).strip();
            if (line.isEmpty()) {
                continue;
            }
            if (line.startsWith("[") && line.endsWith("]")) {
                section = line.substring(1, line.length() - 1).strip();
                continue;
            }
            int equals = line.indexOf('=');
            if (equals > 0) {
                String key = line.substring(0, equals).strip();
                values.put(section.isEmpty() ? key : section + "." + key, line.substring(equals + 1).strip());
            }
        }
        return values;
    }

    /** Cuts a {@code #} comment, but not a {@code #} inside a quoted string. */
    private static String stripComment(String line) {
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"' && (i == 0 || line.charAt(i - 1) != '\\')) {
                quoted = !quoted;
            } else if (c == '#' && !quoted) {
                return line.substring(0, i);
            }
        }
        return line;
    }

    static String render() {
        StringBuilder out = new StringBuilder();
        String section = null;
        for (Value<?> value : VALUES.values()) {
            if (!value.section.equals(section)) {
                section = value.section;
                if (out.length() > 0) {
                    out.append('\n');
                }
                for (String comment : SECTION_COMMENTS.getOrDefault(section, List.of())) {
                    out.append("#").append(comment).append('\n');
                }
                out.append('[').append(section).append("]\n");
            }
            for (String comment : value.comment) {
                out.append("\t#").append(comment).append('\n');
            }
            if (value instanceof IntValue range) {
                out.append("\t#Range: ").append(range.min).append(" ~ ").append(range.max).append('\n');
            }
            out.append('\t').append(value.key).append(" = ").append(value.currentText()).append('\n');
        }
        return out.toString();
    }

    private static <T extends Value<?>> T add(T value) {
        VALUES.put(value.path(), value);
        return value;
    }

    /** One setting. {@link #get()} gives the default until the file is loaded. */
    public abstract static sealed class Value<T> permits BooleanValue, IntValue, StringValue {
        final String section;
        final String key;
        final T defaultValue;
        final List<String> comment;
        private volatile T value;

        Value(String section, String key, T defaultValue, String... comment) {
            this.section = section;
            this.key = key;
            this.defaultValue = defaultValue;
            this.comment = new ArrayList<>(List.of(comment));
            this.value = defaultValue;
        }

        public T get() {
            return value;
        }

        public T getDefault() {
            return defaultValue;
        }

        String path() {
            return section + "." + key;
        }

        void reset() {
            value = defaultValue;
        }

        boolean read(String raw) {
            T parsed = parseValue(raw);
            if (parsed == null) {
                return false;
            }
            value = parsed;
            return true;
        }

        String defaultText() {
            return text(defaultValue);
        }

        String currentText() {
            return text(get());
        }

        abstract T parseValue(String raw);

        abstract String text(T value);
    }

    public static final class BooleanValue extends Value<Boolean> {
        BooleanValue(String section, String key, boolean defaultValue, String... comment) {
            super(section, key, defaultValue, comment);
        }

        @Override
        Boolean parseValue(String raw) {
            return raw.equals("true") ? Boolean.TRUE : raw.equals("false") ? Boolean.FALSE : null;
        }

        @Override
        String text(Boolean value) {
            return value.toString();
        }
    }

    public static final class IntValue extends Value<Integer> {
        final int min;
        final int max;

        IntValue(String section, String key, int defaultValue, int min, int max, String... comment) {
            super(section, key, defaultValue, comment);
            this.min = min;
            this.max = max;
        }

        @Override
        Integer parseValue(String raw) {
            try {
                int parsed = Integer.parseInt(raw);
                return parsed < min || parsed > max ? null : parsed;
            } catch (NumberFormatException e) {
                return null;
            }
        }

        @Override
        String text(Integer value) {
            return value.toString();
        }
    }

    public static final class StringValue extends Value<String> {
        StringValue(String section, String key, String defaultValue, String... comment) {
            super(section, key, defaultValue, comment);
        }

        @Override
        String parseValue(String raw) {
            if (raw.length() < 2 || !(raw.startsWith("\"") && raw.endsWith("\"")
                    || raw.startsWith("'") && raw.endsWith("'"))) {
                return null;
            }
            String inner = raw.substring(1, raw.length() - 1);
            return raw.startsWith("'") ? inner : inner.replace("\\\"", "\"").replace("\\\\", "\\");
        }

        @Override
        String text(String value) {
            return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
        }
    }
}
