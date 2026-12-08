package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.kubejs.event.EventGroup;
import dev.architectury.platform.Mod;
import dev.architectury.platform.Platform;
import dev.latvian.mods.kubejs.KubeJSPlugin;
import dev.latvian.mods.kubejs.event.EventHandler;
import dev.latvian.mods.kubejs.event.Extra;
import dev.latvian.mods.kubejs.script.ScriptType;
import dev.latvian.mods.kubejs.typings.desc.DescriptionContext;
import dev.latvian.mods.kubejs.util.KubeJSPlugins;
import net.bananemdnsa.kjslab.platform.LoaderHooks;
import net.minecraft.SharedConstants;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Reads what this game offers to scripts straight from KubeJS and the mod loader. Every part says
 * which mod it comes from, so the wiki can list the vocabulary per addon.
 */
public final class GameDump {
    private GameDump() {
    }

    /** @param description the mod's own description from its mods.toml, on one line, or empty */
    public record ModEntry(String id, String name, String version, String description) {
    }

    /** @param mod the mod the plugin ships in, or null if it could not be told */
    public record PluginEntry(String className, String mod) {
    }

    /**
     * What the editor runs against, so the web side can pick the right syntax and features.
     *
     * @param minecraft e.g. "1.20.1"
     * @param kubejs    the KubeJS generation: 6 on 1.20.1, 7 on 1.21.1
     * @param loader    "forge" or "fabric" here ("neoforge" on 1.21.1)
     */
    public record Target(String minecraft, int kubejs, String loader) {
    }

    /**
     * @param neoforge only set on 1.21.1; null here
     * @param loaderVersion the loader and its version, e.g. "Forge 47.4.29"
     */
    public record Meta(String minecraft, String neoforge, String kubejs, String editor,
                       List<ModEntry> mods, List<PluginEntry> plugins, Target target, String loaderVersion) {
    }

    /**
     * One event, as scripts write it: {@code group.name(...)}.
     *
     * @param scriptTypes    startup, server and/or client: the script folders it can be used in
     * @param eventClass     the Java class of the event object handed to the callback, or null if
     *                       it cannot be loaded on this side (e.g. client classes on a server)
     * @param target         what goes before the callback, e.g. an item id, or null for none
     * @param targetRequired whether that target must be given
     */
    public record EventEntry(String name, List<String> scriptTypes, String eventClass, String mod,
                             boolean hasResult, String target, boolean targetRequired) {
    }

    /** @param mod the mod most of its events come from */
    public record GroupEntry(String name, String mod, List<EventEntry> events) {
    }

    public record Events(List<GroupEntry> groups) {
    }

    public static Meta meta() {
        List<ModEntry> mods = new ArrayList<>();
        for (Mod mod : Platform.getMods()) {
            String description = mod.getDescription() == null ? "" : mod.getDescription().strip().replaceAll("\\s+", " ");
            mods.add(new ModEntry(mod.getModId(), mod.getName(), mod.getVersion(), description));
        }
        mods.sort(Comparator.comparing(ModEntry::id));

        List<PluginEntry> plugins = new ArrayList<>();
        for (KubeJSPlugin plugin : KubeJSPlugins.getAll()) {
            plugins.add(new PluginEntry(plugin.getClass().getName(), ModOrigin.of(plugin.getClass())));
        }
        plugins.sort(Comparator.comparing(PluginEntry::className));

        String minecraft = SharedConstants.getCurrentVersion().getName();
        Target target = new Target(minecraft, 6, Platform.isForge() ? "forge" : "fabric");
        return new Meta(minecraft, null, version("kubejs"), version("kjslab"), mods, plugins, target,
                LoaderHooks.loaderVersion());
    }

    public static Events events() {
        List<GroupEntry> groups = new ArrayList<>();
        for (EventGroup group : EventGroup.getGroups().values()) {
            List<EventEntry> events = new ArrayList<>();
            Map<String, Integer> modCount = new HashMap<>();
            for (EventHandler handler : group.getHandlers().values()) {
                EventEntry event = event(handler);
                events.add(event);
                if (event.mod() != null) {
                    modCount.merge(event.mod(), 1, Integer::sum);
                }
            }
            events.sort(Comparator.comparing(EventEntry::name));
            String mod = modCount.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse(null);
            groups.add(new GroupEntry(group.name, mod, events));
        }
        groups.sort(Comparator.comparing(GroupEntry::name));
        return new Events(groups);
    }

    private static EventEntry event(EventHandler handler) {
        List<String> types = new ArrayList<>();
        for (ScriptType type : ScriptType.VALUES) {
            if (handler.scriptTypePredicate.test(type)) {
                types.add(type.name.toLowerCase(Locale.ROOT));
            }
        }
        String eventClass = null;
        String mod = null;
        try {
            Class<?> type = handler.eventType.get();
            eventClass = type.getName();
            mod = ModOrigin.of(type);
        } catch (LinkageError | RuntimeException e) {
            // A client-only event on a dedicated server, or an addon class that fails to load:
            // the event is still listed, just without its type.
        }
        // KubeJS 6 calls what goes before the callback the event's "extra".
        Extra extra = handler.extra;
        String targetName = null;
        if (extra != null) {
            try {
                targetName = extra.describeType.apply(DescriptionContext.DISPLAY).build();
            } catch (RuntimeException | LinkageError e) {
                targetName = "string";
            }
        }
        return new EventEntry(handler.name, types, eventClass, mod, handler.getHasResult(),
                targetName, extra != null && extra.required);
    }

    private static String version(String modId) {
        return Platform.getOptionalMod(modId).map(Mod::getVersion).orElse(null);
    }
}
