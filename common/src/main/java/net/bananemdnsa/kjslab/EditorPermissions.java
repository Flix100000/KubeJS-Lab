package net.bananemdnsa.kjslab;

import net.bananemdnsa.kjslab.web.Area;
import com.mojang.authlib.GameProfile;
import net.minecraft.commands.Commands;
import net.bananemdnsa.kjslab.platform.LoaderHooks;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.ServerOpListEntry;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The permission nodes of the editor. Without a permission mod every node falls back to op level 2
 * (the level of /reload), so a plain server behaves like before. With one, each can be granted on
 * its own, e.g. letting someone edit client scripts only.
 */
public final class EditorPermissions {
    /** Op level that grants every node when no permission mod decides. */
    public static final int DEFAULT_OP_LEVEL = Commands.LEVEL_GAMEMASTERS;

    private static final List<String> NAMES = new ArrayList<>();

    public static final Node WIKI_VIEW = node("wiki.view");
    public static final Node FILES_READ = node("files.read");
    public static final Node RELOAD = node("reload");
    /** The game's own configs and logs, read only. */
    public static final Node FILES_READ_GAME = node("files.read.game");
    private static final Map<Area, Node> FILES_WRITE = new EnumMap<>(Area.class);

    static {
        for (Area area : Area.values()) {
            FILES_WRITE.put(area, node("files.write." + area.id));
        }
    }

    private EditorPermissions() {
    }

    /** One permission node, {@code kjslab.<name>}. */
    public record Node(String name) {
        public String getNodeName() {
            return KjsLab.MOD_ID + "." + name;
        }
    }

    private static Node node(String name) {
        NAMES.add(name);
        return new Node(name);
    }

    /** Declares every node with the loader's permission system. Once, at mod start. */
    public static void register() {
        LoaderHooks.registerPermissions(List.copyOf(NAMES));
    }

    /** What one player may do right now. */
    public record Access(boolean wiki, boolean read, Set<Area> write, boolean reload, boolean game) {
        public boolean any() {
            return wiki || read || reload || game || !write.isEmpty();
        }
    }

    /** Everything: for the server console, which runs the server anyway. */
    public static final Access ALL = new Access(true, true, EnumSet.allOf(Area.class), true, true);

    /**
     * For someone not online, e.g. using the direct web port without the game running. Asks the
     * permission mod, which falls back to the ops list. Server thread.
     */
    public static Access ofOffline(UUID player) {
        Set<Area> write = EnumSet.noneOf(Area.class);
        FILES_WRITE.forEach((area, node) -> {
            if (LoaderHooks.hasOfflinePermission(player, node.name())) {
                write.add(area);
            }
        });
        return new Access(LoaderHooks.hasOfflinePermission(player, WIKI_VIEW.name()),
                LoaderHooks.hasOfflinePermission(player, FILES_READ.name()), write,
                LoaderHooks.hasOfflinePermission(player, RELOAD.name()),
                LoaderHooks.hasOfflinePermission(player, FILES_READ_GAME.name()));
    }

    /** The default for someone not online: on the ops list with at least {@link #DEFAULT_OP_LEVEL}. */
    public static boolean isOfflineOp(UUID player) {
        MinecraftServer server = KjsLab.server();
        if (server == null || player == null) {
            return false;
        }
        // The ops list is keyed by UUID; the name plays no part in the lookup.
        ServerOpListEntry entry = server.getPlayerList().getOps().get(new GameProfile(player, ""));
        return entry != null && entry.getLevel() >= DEFAULT_OP_LEVEL;
    }

    /** Must run on the server thread, like everything that reads player state. */
    public static Access of(ServerPlayer player) {
        Set<Area> write = EnumSet.noneOf(Area.class);
        FILES_WRITE.forEach((area, node) -> {
            if (has(player, node)) {
                write.add(area);
            }
        });
        return new Access(has(player, WIKI_VIEW), has(player, FILES_READ), write, has(player, RELOAD), has(player, FILES_READ_GAME));
    }

    /**
     * While a player logs in, the game sends them its commands before a permission mod may have
     * loaded their data (LuckPerms then throws, and the login failed). Until then the op level
     * decides; {@link KjsLab} sends the commands again once the login is through.
     */
    private static boolean has(ServerPlayer player, Node node) {
        try {
            return LoaderHooks.hasPermission(player, node.name());
        } catch (RuntimeException e) {
            return player.hasPermissions(DEFAULT_OP_LEVEL);
        }
    }

    public static String writeNodeName(Area area) {
        return FILES_WRITE.get(area).getNodeName();
    }
}
