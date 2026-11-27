package net.bananemdnsa.kjseditor;

import net.bananemdnsa.kjseditor.web.Area;
import net.minecraft.commands.Commands;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.neoforge.server.permission.PermissionAPI;
import net.neoforged.neoforge.server.permission.events.PermissionGatherEvent;
import net.neoforged.neoforge.server.permission.nodes.PermissionNode;
import net.neoforged.neoforge.server.permission.nodes.PermissionTypes;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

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
    private static final Map<Area, PermissionNode<Boolean>> FILES_WRITE = new EnumMap<>(Area.class);

    static {
        for (Area area : Area.values()) {
            FILES_WRITE.put(area, node("files.write." + area.id));
        }
    }

    private EditorPermissions() {
    }

    private static PermissionNode<Boolean> node(String name) {
        PermissionNode<Boolean> node = new PermissionNode<>(KjsEditor.MOD_ID, name, PermissionTypes.BOOLEAN,
                (player, uuid, context) -> player != null && player.hasPermissions(DEFAULT_OP_LEVEL));
        String key = "kjseditor.permission." + name;
        node.setInformation(Component.translatable(key), Component.translatable(key + ".description"));
        return node;
    }

    public static void register(PermissionGatherEvent.Nodes event) {
        event.addNodes(WIKI_VIEW, FILES_READ, RELOAD);
        event.addNodes(FILES_WRITE.values().toArray(PermissionNode<?>[]::new));
    }

    /** What one player may do right now. */
    public record Access(boolean wiki, boolean read, Set<Area> write, boolean reload) {
        public boolean any() {
            return wiki || read || reload || !write.isEmpty();
        }
    }

    /** Must run on the server thread, like everything that reads player state. */
    public static Access of(ServerPlayer player) {
        Set<Area> write = EnumSet.noneOf(Area.class);
        FILES_WRITE.forEach((area, node) -> {
            if (PermissionAPI.getPermission(player, node)) {
                write.add(area);
            }
        });
        return new Access(PermissionAPI.getPermission(player, WIKI_VIEW), PermissionAPI.getPermission(player, FILES_READ),
                write, PermissionAPI.getPermission(player, RELOAD));
    }

    public static String writeNodeName(Area area) {
        return FILES_WRITE.get(area).getNodeName();
    }
}
