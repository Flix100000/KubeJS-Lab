package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.kubejs.event.EventGroup;
import dev.latvian.mods.kubejs.event.EventGroups;
import dev.latvian.mods.kubejs.event.EventHandler;
import dev.latvian.mods.kubejs.event.EventTargetType;
import dev.latvian.mods.kubejs.plugin.KubeJSPlugin;
import dev.latvian.mods.kubejs.plugin.KubeJSPlugins;
import dev.latvian.mods.kubejs.script.ScriptType;
import net.minecraft.SharedConstants;
import net.neoforged.fml.ModList;
import net.neoforged.fml.loading.FMLLoader;
import net.neoforged.neoforgespi.language.IModFileInfo;
import net.neoforged.neoforgespi.language.IModInfo;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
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

    public record Meta(String minecraft, String neoforge, String kubejs, String editor,
                       List<ModEntry> mods, List<PluginEntry> plugins) {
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
        for (IModInfo mod : ModList.get().getMods()) {
            String description = mod.getDescription() == null ? "" : mod.getDescription().strip().replaceAll("\\s+", " ");
            mods.add(new ModEntry(mod.getModId(), mod.getDisplayName(), mod.getVersion().toString(), description));
        }
        mods.sort(Comparator.comparing(ModEntry::id));

        Map<String, String> modules = modsByModule();
        List<PluginEntry> plugins = new ArrayList<>();
        for (KubeJSPlugin plugin : KubeJSPlugins.getAll()) {
            plugins.add(new PluginEntry(plugin.getClass().getName(), modOf(plugin.getClass(), modules)));
        }
        plugins.sort(Comparator.comparing(PluginEntry::className));

        return new Meta(SharedConstants.getCurrentVersion().getName(), FMLLoader.versionInfo().neoForgeVersion(),
                version("kubejs"), version("kjslab"), mods, plugins);
    }

    public static Events events() {
        Map<String, String> modules = modsByModule();
        List<GroupEntry> groups = new ArrayList<>();
        for (EventGroup group : EventGroups.ALL.get().map().values()) {
            List<EventEntry> events = new ArrayList<>();
            Map<String, Integer> modCount = new HashMap<>();
            for (EventHandler handler : group.getHandlers().values()) {
                EventEntry event = event(handler, modules);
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

    private static EventEntry event(EventHandler handler, Map<String, String> modules) {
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
            mod = modOf(type, modules);
        } catch (LinkageError | RuntimeException e) {
            // A client-only event on a dedicated server, or an addon class that fails to load:
            // the event is still listed, just without its type.
        }
        EventTargetType<?> target = handler.target;
        String targetName = target == null ? null
                : target.describeType != null ? target.describeType.toString() : target.type.getSimpleName();
        return new EventEntry(handler.name, types, eventClass, mod, handler.getResult() != null,
                targetName, target != null && handler.targetRequired);
    }

    /** Mods by the Java module their file is loaded as, so a class tells which mod it is from. */
    private static Map<String, String> modsByModule() {
        Map<String, String> modules = new LinkedHashMap<>();
        for (IModFileInfo file : ModList.get().getModFiles()) {
            if (!file.getMods().isEmpty()) {
                modules.put(file.moduleName(), file.getMods().get(0).getModId());
            }
        }
        return modules;
    }

    private static String modOf(Class<?> type, Map<String, String> modules) {
        Module module = type.getModule();
        return module.isNamed() ? modules.get(module.getName()) : null;
    }

    private static String version(String modId) {
        return ModList.get().getModContainerById(modId)
                .map(container -> container.getModInfo().getVersion().toString()).orElse(null);
    }
}
