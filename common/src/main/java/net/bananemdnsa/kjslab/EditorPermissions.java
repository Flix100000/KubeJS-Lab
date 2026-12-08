package net.bananemdnsa.kjslab;

import net.bananemdnsa.kjslab.web.Area;
import com.mojang.authlib.GameProfile;
import net.minecraft.commands.Commands;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.ServerOpListEntry;
import net.neoforged.neoforge.server.ServerLifecycleHooks;
import net.neoforged.neoforge.server.permission.PermissionAPI;
import net.neoforged.neoforge.server.permission.events.PermissionGatherEvent;
import net.neoforged.neoforge.server.permission.nodes.PermissionNode;
import net.neoforged.neoforge.server.permission.nodes.PermissionTypes;

import java.util.EnumMap;
import java.util.EnumSet;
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

    public static final PermissionNode<Boolean> WIKI_VIEW = node("wiki.view");
    public static final PermissionNode<Boolean> FILES_READ = node("files.read");
    public static final PermissionNode<Boolean> RELOAD = node("reload");
    /** The game's own configs and logs, read only. */
    public static final PermissionNode<Boolean> FILES_READ_GAME = node("files.read.game");
    private static final Map<Area, PermissionNode<Boolean>> FILES_WRITE = new EnumMap<>(Area.class);

    static {
        for (Area area : Area.values()) {
            FILES_WRITE.put(area, node("files.write." + area.id));
        }
    }

    private EditorPermissions() {
    }

    private static PermissionNode<Boolean> node(String name) {
        PermissionNode<Boolean> node = new PermissionNode<>(KjsLab.MOD_ID, name, PermissionTypes.BOOLEAN,
                (player, uuid, context) -> player != null ? player.hasPermissions(DEFAULT_OP_LEVEL) : isOfflineOp(uuid));
        String key = "kjslab.permission." + name;
        node.setInformation(Component.translatable(key), Component.translatable(key + ".description"));
        return node;
    }

    public static void register(PermissionGatherEvent.Nodes event) {
        event.addNodes(WIKI_VIEW, FILES_READ, RELOAD, FILES_READ_GAME);
        event.addNodes(FILES_WRITE.values().toArray(PermissionNode<?>[]::new));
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
            if (PermissionAPI.getOfflinePermission(player, node)) {
                write.add(area);
            }
        });
        return new Access(PermissionAPI.getOfflinePermission(player, WIKI_VIEW),
                PermissionAPI.getOfflinePermission(player, FILES_READ), write,
                PermissionAPI.getOfflinePermission(player, RELOAD), PermissionAPI.getOfflinePermission(player, FILES_READ_GAME));
    }

    private static boolean isOfflineOp(UUID player) {
        MinecraftServer server = ServerLifecycleHooks.getCurrentServer();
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
    private static boolean has(ServerPlayer player, PermissionNode<Boolean> node) {
        try {
            return PermissionAPI.getPermission(player, node);
        } catch (RuntimeException e) {
            return player.hasPermissions(DEFAULT_OP_LEVEL);
        }
    }

    public static String writeNodeName(Area area) {
        return FILES_WRITE.get(area).getNodeName();
    }
}
