package net.bananemdnsa.kjslab.platform.forge;

import net.bananemdnsa.kjslab.EditorPermissions;
import net.bananemdnsa.kjslab.KjsLab;
import com.google.gson.JsonElement;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.level.storage.loot.LootDataType;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraftforge.common.ForgeHooks;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.common.util.FakePlayerFactory;
import net.minecraftforge.event.OnDatapackSyncEvent;
import net.minecraftforge.fml.ModList;
import net.minecraftforge.fml.loading.FMLLoader;
import net.minecraftforge.forgespi.language.IModFileInfo;
import net.minecraftforge.server.permission.PermissionAPI;
import net.minecraftforge.server.permission.events.PermissionGatherEvent;
import net.minecraftforge.server.permission.nodes.PermissionNode;
import net.minecraftforge.server.permission.nodes.PermissionTypes;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Forge side of {@link net.bananemdnsa.kjslab.platform.LoaderHooks}. */
public final class LoaderHooksImpl {
    private static final Map<String, PermissionNode<Boolean>> NODES = new LinkedHashMap<>();
    private static Map<String, String> modules;

    private LoaderHooksImpl() {
    }

    public static void registerPermissions(List<String> names) {
        for (String name : names) {
            PermissionNode<Boolean> node = new PermissionNode<>(KjsLab.MOD_ID, name, PermissionTypes.BOOLEAN,
                    (player, uuid, context) -> player != null
                            ? player.hasPermissions(EditorPermissions.DEFAULT_OP_LEVEL)
                            : EditorPermissions.isOfflineOp(uuid));
            String key = "kjslab.permission." + name;
            node.setInformation(Component.translatable(key), Component.translatable(key + ".description"));
            NODES.put(name, node);
        }
        MinecraftForge.EVENT_BUS.addListener((PermissionGatherEvent.Nodes event) ->
                event.addNodes(NODES.values().toArray(PermissionNode<?>[]::new)));
    }

    public static boolean hasPermission(ServerPlayer player, String name) {
        return PermissionAPI.getPermission(player, NODES.get(name));
    }

    public static boolean hasOfflinePermission(UUID player, String name) {
        return PermissionAPI.getOfflinePermission(player, NODES.get(name));
    }

    public static ServerPlayer fakePlayer(ServerLevel level) {
        return FakePlayerFactory.getMinecraft(level);
    }

    public static void onDataReloaded(Runnable action) {
        // Without a player it is a whole data reload, not a join.
        MinecraftForge.EVENT_BUS.addListener((OnDatapackSyncEvent event) -> {
            if (event.getPlayer() == null) {
                action.run();
            }
        });
    }

    /** Forge loads every mod file as its own module, named in the file's info. */
    public static synchronized String modOf(Class<?> type) {
        if (modules == null) {
            modules = new HashMap<>();
            for (IModFileInfo file : ModList.get().getModFiles()) {
                if (!file.getMods().isEmpty()) {
                    modules.put(file.moduleName(), file.getMods().get(0).getModId());
                }
            }
        }
        Module module = type.getModule();
        return module.isNamed() ? modules.get(module.getName()) : null;
    }

    public static LootTable parseLootTable(ResourceLocation id, JsonElement json) {
        LootTable table = ForgeHooks.loadLootTable(LootDataType.TABLE.parser(), id, json, true);
        if (table == null) {
            throw new IllegalArgumentException("it is empty");
        }
        return table;
    }

    public static String loaderVersion() {
        return "Forge " + FMLLoader.versionInfo().forgeVersion();
    }
}
