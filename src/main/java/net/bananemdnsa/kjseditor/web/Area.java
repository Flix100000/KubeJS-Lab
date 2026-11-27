package net.bananemdnsa.kjseditor.web;

import java.util.Locale;

/**
 * Which write permission a path inside kubejs/ falls under. Decided by its top folder, the way
 * KubeJS itself splits scripts and resources by side.
 */
public enum Area {
    STARTUP("startup"),
    SERVER("server"),
    CLIENT("client"),
    /** Everything else in kubejs/, such as config/ or a README. */
    OTHER("other");

    /** As used in permission node names and in the browser. */
    public final String id;

    Area(String id) {
        this.id = id;
    }

    /**
     * @param topFolder the first part of the path below kubejs/. Compared the way Windows compares
     *                  names (any case, trailing dots and spaces dropped), since that is how a
     *                  folder on disk would be matched there.
     */
    public static Area ofFolder(String topFolder) {
        String name = topFolder.toLowerCase(Locale.ROOT).replaceAll("[. ]+$", "");
        return switch (name) {
            case "startup_scripts" -> STARTUP;
            case "server_scripts", "data" -> SERVER;
            case "client_scripts", "assets" -> CLIENT;
            default -> OTHER;
        };
    }
}
