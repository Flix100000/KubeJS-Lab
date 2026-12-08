package net.bananemdnsa.kjslab.platform;

import dev.architectury.injectables.annotations.ExpectPlatform;
import com.google.gson.JsonElement;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.server.level.ServerPlayer;

import java.util.List;
import java.util.UUID;

/**
 * The few things Architectury has no common API for. Each method has a Forge and a Fabric version
 * ({@code platform.forge.LoaderHooksImpl}, {@code platform.fabric.LoaderHooksImpl}).
 */
public final class LoaderHooks {
    private LoaderHooks() {
    }

    /**
     * Declares the permission nodes {@code kjslab.<name>}. Without a permission mod each falls back
     * to the op level ({@link net.bananemdnsa.kjslab.EditorPermissions#DEFAULT_OP_LEVEL}).
     */
    @ExpectPlatform
    public static void registerPermissions(List<String> names) {
        throw new AssertionError();
    }

    /** Whether an online player has {@code kjslab.<name>}. Server thread. */
    @ExpectPlatform
    public static boolean hasPermission(ServerPlayer player, String name) {
        throw new AssertionError();
    }

    /** Whether someone who is not online has {@code kjslab.<name>}. Server thread. */
    @ExpectPlatform
    public static boolean hasOfflinePermission(UUID player, String name) {
        throw new AssertionError();
    }

    /** A player without a connection, for loot that wants a killer or a tool holder. */
    @ExpectPlatform
    public static ServerPlayer fakePlayer(ServerLevel level) {
        throw new AssertionError();
    }

    /** Runs the action on the server thread after every data reload (/reload), not on joins. */
    @ExpectPlatform
    public static void onDataReloaded(Runnable action) {
        throw new AssertionError();
    }

    /**
     * The id of the mod a class ships in, or null for a class outside any mod (Java itself,
     * libraries). Forge tells by the class's module, Fabric by the file it was loaded from.
     */
    @ExpectPlatform
    public static String modOf(Class<?> type) {
        throw new AssertionError();
    }

    /**
     * Reads a loot table from data pack JSON. Throws with the reason if it is not one. Forge
     * reads tables only inside its own loot context, so each loader does it its way.
     */
    @ExpectPlatform
    public static LootTable parseLootTable(ResourceLocation id, JsonElement json) {
        throw new AssertionError();
    }

    /** The loader and its version, e.g. "Forge 47.4.29" or "Fabric 0.20.1". */
    @ExpectPlatform
    public static String loaderVersion() {
        throw new AssertionError();
    }
}
