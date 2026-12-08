package net.bananemdnsa.kjslab.platform.fabric;

import me.lucko.fabric.api.permissions.v0.Permissions;
import net.bananemdnsa.kjslab.EditorPermissions;
import net.bananemdnsa.kjslab.KjsLab;
import net.fabricmc.fabric.api.entity.FakePlayer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.fabricmc.loader.api.ModContainer;
import com.google.gson.JsonElement;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.storage.loot.LootDataType;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.server.level.ServerPlayer;

import java.net.URISyntaxException;
import java.nio.file.Path;
import java.security.CodeSource;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Fabric side of {@link net.bananemdnsa.kjslab.platform.LoaderHooks}. Permissions go through
 * lucko's fabric-permissions-api (bundled), which LuckPerms and other permission mods answer;
 * without one it gives back the op-level default.
 */
public final class LoaderHooksImpl {
    private LoaderHooksImpl() {
    }

    public static void registerPermissions(List<String> names) {
        // Fabric permission mods learn nodes when they are first asked; nothing to declare.
    }

    public static boolean hasPermission(ServerPlayer player, String name) {
        return Permissions.check(player, node(name), player.hasPermissions(EditorPermissions.DEFAULT_OP_LEVEL));
    }

    public static boolean hasOfflinePermission(UUID player, String name) {
        boolean fallback = EditorPermissions.isOfflineOp(player);
        try {
            // A permission mod may have to load the player from its storage first.
            return Permissions.check(player, node(name), fallback).get(5, TimeUnit.SECONDS);
        } catch (Exception e) {
            KjsLab.LOGGER.warn("Permission check for {} timed out or failed, using the op list", player, e);
            return fallback;
        }
    }

    public static ServerPlayer fakePlayer(ServerLevel level) {
        return FakePlayer.get(level);
    }

    public static void onDataReloaded(Runnable action) {
        ServerLifecycleEvents.END_DATA_PACK_RELOAD.register((server, resources, success) -> action.run());
    }

    private static Map<Path, String> origins;

    /**
     * Fabric has no modules: the file (jar, or classes folder in a dev client) the class was loaded
     * from tells, matched against where each mod came from. Mods inside another mod's jar have
     * their own extracted file.
     */
    public static synchronized String modOf(Class<?> type) {
        if (origins == null) {
            origins = new HashMap<>();
            for (ModContainer mod : FabricLoader.getInstance().getAllMods()) {
                for (Path path : mod.getOrigin().getKind() == net.fabricmc.loader.api.metadata.ModOrigin.Kind.PATH
                        ? mod.getOrigin().getPaths() : List.<Path>of()) {
                    origins.putIfAbsent(path.toAbsolutePath().normalize(), mod.getMetadata().getId());
                }
            }
        }
        CodeSource source = type.getProtectionDomain() == null ? null : type.getProtectionDomain().getCodeSource();
        if (source == null || source.getLocation() == null) {
            return null;
        }
        try {
            return origins.get(Path.of(source.getLocation().toURI()).toAbsolutePath().normalize());
        } catch (URISyntaxException | RuntimeException e) {
            return null;
        }
    }

    public static LootTable parseLootTable(ResourceLocation id, JsonElement json) {
        LootTable table = LootDataType.TABLE.parser().fromJson(json, LootTable.class);
        if (table == null) {
            throw new IllegalArgumentException("it is empty");
        }
        return table;
    }

    public static String loaderVersion() {
        return "Fabric " + FabricLoader.getInstance().getModContainer("fabricloader")
                .map(mod -> mod.getMetadata().getVersion().getFriendlyString()).orElse("?");
    }

    private static String node(String name) {
        return KjsLab.MOD_ID + "." + name;
    }
}
