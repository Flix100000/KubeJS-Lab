package net.bananemdnsa.kjseditor;

import net.neoforged.neoforge.common.ModConfigSpec;

/** {@code config/kjseditor-common.toml}. Only read by dedicated servers so far. */
public final class EditorConfig {
    public static final ModConfigSpec SPEC;
    public static final ModConfigSpec.BooleanValue DIRECT_ENABLED;
    public static final ModConfigSpec.ConfigValue<String> DIRECT_BIND;
    public static final ModConfigSpec.IntValue DIRECT_PORT;
    public static final ModConfigSpec.ConfigValue<String> DIRECT_PUBLIC_URL;

    static {
        ModConfigSpec.Builder builder = new ModConfigSpec.Builder();
        builder.comment(
                "Lets a dedicated server serve the editor itself, so admins can edit scripts without",
                "starting the game. Players in game do not need this: /kjseditor works without it.",
                "Get a link with '/kjseditor web' (in game or in the server console).",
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
        SPEC = builder.build();
    }

    private EditorConfig() {
    }
}
