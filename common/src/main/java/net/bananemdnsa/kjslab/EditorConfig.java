package net.bananemdnsa.kjslab;

import net.neoforged.neoforge.common.ModConfigSpec;

/** {@code config/kjslab-common.toml}. Only read by dedicated servers so far. */
public final class EditorConfig {
    public static final ModConfigSpec SPEC;
    public static final ModConfigSpec.BooleanValue DIRECT_ENABLED;
    public static final ModConfigSpec.ConfigValue<String> DIRECT_BIND;
    public static final ModConfigSpec.IntValue DIRECT_PORT;
    public static final ModConfigSpec.ConfigValue<String> DIRECT_PUBLIC_URL;
    public static final ModConfigSpec.IntValue HISTORY_KEEP_VERSIONS;
    public static final ModConfigSpec.IntValue HISTORY_KEEP_DAYS;
    public static final ModConfigSpec.IntValue TRASH_KEEP_DAYS;
    public static final ModConfigSpec.IntValue AUDIT_MAX_KB;

    static {
        ModConfigSpec.Builder builder = new ModConfigSpec.Builder();
        builder.comment(
                "Lets a dedicated server serve the editor itself, so admins can edit scripts without",
                "starting the game. Players in game do not need this: /kjslab works without it.",
                "Get a link with '/kjslab web' (in game or in the server console).",
                "WARNING: plain HTTP, not encrypted. Keep the default bind address and reach it through",
                "an SSH tunnel, or put an HTTPS reverse proxy in front before opening it to a network."
        ).push("directWeb");
        DIRECT_ENABLED = builder.comment("Start the direct web server with a dedicated server.")
                .define("enabled", false);
        DIRECT_BIND = builder.comment("Address to listen on. 127.0.0.1 = only this machine; 0.0.0.0 = every network.")
                .define("bindAddress", "127.0.0.1");
        DIRECT_PORT = builder.comment("Port to listen on.")
                .defineInRange("port", 8765, 1, 65535);
        DIRECT_PUBLIC_URL = builder.comment(
                        "How browsers reach it, e.g. https://editor.example.com behind a proxy. Used for the",
                        "links, and the only other host name accepted. Empty = http://<bindAddress>:<port>.")
                .define("publicUrl", "");
        builder.pop();

        builder.comment("Earlier versions of saved files, the trash and the audit log, all under <game>/kjslab/.")
                .push("files");
        HISTORY_KEEP_VERSIONS = builder.comment("Versions kept per file no matter how old they are.")
                .defineInRange("historyKeepVersions", 20, 1, 10000);
        HISTORY_KEEP_DAYS = builder.comment("Versions younger than this many days are kept no matter how many there are.")
                .defineInRange("historyKeepDays", 30, 0, 36500);
        TRASH_KEEP_DAYS = builder.comment("Deleted files older than this many days are removed for good at server start. 0 = never.")
                .defineInRange("trashKeepDays", 0, 0, 36500);
        AUDIT_MAX_KB = builder.comment("When audit.log grows past this size (KiB), it becomes audit.log.1 and a new one starts. 0 = never.")
                .defineInRange("auditMaxKb", 1024, 0, 1048576);
        builder.pop();
        SPEC = builder.build();
    }

    /** A config value, or its default while the config is not loaded (e.g. in tests). */
    public static int intOr(ModConfigSpec.IntValue value) {
        try {
            return value.get();
        } catch (IllegalStateException e) {
            return value.getDefault();
        }
    }

    private EditorConfig() {
    }
}
