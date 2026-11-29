package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.kubejs.event.EventGroup;
import dev.latvian.mods.kubejs.event.EventGroups;
import dev.latvian.mods.kubejs.event.EventHandler;
import dev.latvian.mods.kubejs.script.KubeJSContext;
import dev.latvian.mods.kubejs.script.ScriptType;
import dev.latvian.mods.rhino.Context;
import dev.latvian.mods.rhino.ContextFactory;
import dev.latvian.mods.rhino.Scriptable;
import dev.latvian.mods.rhino.Wrapper;
import net.bananemdnsa.kjslab.KjsLab;
import net.minecraft.server.MinecraftServer;
import net.neoforged.fml.ModList;
import net.neoforged.neoforgespi.language.IModFileInfo;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.TimeUnit;

/**
 * The Java side of the dump: every class a script can reach, starting from the event objects and
 * the global bindings. Built once; the browser loads the index first and then one package at a
 * time, since all of it together runs into megabytes.
 */
public final class ClassDump {
    /** A guard against runaway walks; a large modpack stays well below it. */
    private static final int MAX_CLASSES = 20_000;

    /**
     * A global name scripts can use without importing anything.
     *
     * @param kind  "class" (static members, e.g. {@code Item.of}), "object" (an instance, e.g.
     *              {@code Utils}) or "value" (anything else)
     * @param type  the Java class behind it, or the JS type for values
     * @param mod   the mod that class ships in, so the wiki can list it under its addon; null if unknown
     */
    public record Binding(String name, List<String> scriptTypes, String kind, String type, String mod) {
        public Binding(String name, List<String> scriptTypes, String kind, String type) {
            this(name, scriptTypes, kind, type, null);
        }
    }

    public record PackageEntry(String name, List<String> classes) {
    }

    public record Index(List<Binding> bindings, List<String> eventClasses, List<PackageEntry> packages,
                        int classCount, boolean truncated) {
    }

    private final Index index;
    private final Map<String, List<ClassReflector.ClassEntry>> packages;

    private ClassDump(Index index, Map<String, List<ClassReflector.ClassEntry>> packages) {
        this.index = index;
        this.packages = packages;
    }

    public Index index() {
        return index;
    }

    /** Every class in the dump, for the TypeScript declarations. */
    public List<ClassReflector.ClassEntry> allClasses() {
        return packages.values().stream().flatMap(List::stream).toList();
    }

    /** Null for a package not in the dump. */
    public List<ClassReflector.ClassEntry> classesIn(String packageName) {
        return packages.get(packageName);
    }

    public static ClassDump build(MinecraftServer server) throws Exception {
        // The server thread already has a script context, so reading the bindings there creates none.
        Map<String, BindingFound> found = server.submit(ClassDump::bindings).get(30, TimeUnit.SECONDS);

        Set<Class<?>> roots = new LinkedHashSet<>();
        List<String> eventClasses = new ArrayList<>();
        for (EventGroup group : EventGroups.ALL.get().map().values()) {
            for (EventHandler handler : group.getHandlers().values()) {
                try {
                    Class<?> type = handler.eventType.get();
                    roots.add(type);
                    eventClasses.add(type.getName());
                } catch (LinkageError | RuntimeException e) {
                    // Client-only on a dedicated server; listed without type in the events dump.
                }
            }
        }
        List<Binding> bindings = new ArrayList<>();
        for (BindingFound binding : found.values()) {
            bindings.add(binding.toBinding());
            if (binding.javaClass != null) {
                roots.add(binding.javaClass);
            }
        }
        bindings.sort(Comparator.comparing(Binding::name));
        // What registry events create (item and block builders), for the startup forms.
        roots.addAll(BuilderDump.builderClasses());

        Map<String, String> modules = new LinkedHashMap<>();
        for (IModFileInfo file : ModList.get().getModFiles()) {
            if (!file.getMods().isEmpty()) {
                modules.put(file.moduleName(), file.getMods().get(0).getModId());
            }
        }
        ClassReflector.Walk walk = ClassReflector.walk(roots, MAX_CLASSES, type -> {
            Module module = type.getModule();
            return ClassReflector.describe(type, module.isNamed() ? modules.get(module.getName()) : null);
        });
        if (walk.truncated()) {
            KjsLab.LOGGER.warn("KubeJS Lab class dump stopped at {} classes", MAX_CLASSES);
        }

        Map<String, List<ClassReflector.ClassEntry>> byPackage = new TreeMap<>();
        for (ClassReflector.ClassEntry entry : walk.classes().values()) {
            byPackage.computeIfAbsent(entry.packageName(), name -> new ArrayList<>()).add(entry);
        }
        List<PackageEntry> packageList = new ArrayList<>();
        byPackage.forEach((name, classes) -> {
            classes.sort(Comparator.comparing(ClassReflector.ClassEntry::simpleName));
            packageList.add(new PackageEntry(name, classes.stream().map(ClassReflector.ClassEntry::simpleName).toList()));
        });
        eventClasses.sort(null);
        Index index = new Index(bindings, eventClasses.stream().distinct().toList(), packageList,
                walk.classes().size(), walk.truncated());
        return new ClassDump(index, byPackage);
    }

    private static final class BindingFound {
        final String name;
        final Set<String> scriptTypes = new LinkedHashSet<>();
        String kind;
        String type;
        Class<?> javaClass;

        BindingFound(String name) {
            this.name = name;
        }

        Binding toBinding() {
            return new Binding(name, List.copyOf(scriptTypes), kind, type, ModOrigin.of(javaClass));
        }
    }

    /** Server thread. The global names of each script type's top-level scope. */
    private static Map<String, BindingFound> bindings() {
        Map<String, BindingFound> found = new TreeMap<>();
        for (ScriptType scriptType : ScriptType.VALUES) {
            WeakReference<ContextFactory> reference = scriptType.console.contextFactory;
            ContextFactory factory = reference == null ? null : reference.get();
            if (factory == null) {
                continue; // e.g. client scripts on a dedicated server
            }
            try {
                Context context = factory.enter();
                if (!(context instanceof KubeJSContext kubejs)) {
                    continue;
                }
                Scriptable scope = kubejs.topLevelScope;
                for (Object id : scope.getIds(context)) {
                    if (!(id instanceof String name)) {
                        continue;
                    }
                    Object value = scope.get(context, name, scope);
                    BindingFound binding = found.computeIfAbsent(name, BindingFound::new);
                    binding.scriptTypes.add(scriptType.name.toLowerCase(Locale.ROOT));
                    if (binding.kind == null) {
                        classify(binding, value);
                    }
                }
            } catch (RuntimeException | LinkageError e) {
                KjsLab.LOGGER.warn("Could not read the {} script bindings", scriptType.name, e);
            }
        }
        // JavaScript's own globals (Math, JSON, ...) are not KubeJS vocabulary.
        found.values().removeIf(binding -> binding.kind == null);
        return found;
    }

    private static void classify(BindingFound binding, Object value) {
        Object unwrapped = value instanceof Wrapper ? Wrapper.unwrapped(value) : value;
        if (unwrapped instanceof Class<?> type) {
            binding.kind = "class";
            binding.type = type.getName();
            binding.javaClass = type;
        } else if (unwrapped != null && unwrapped != value) {
            binding.kind = "object";
            binding.type = unwrapped.getClass().getName();
            binding.javaClass = unwrapped.getClass();
        } else if (unwrapped != null && !unwrapped.getClass().getName().startsWith("dev.latvian.mods.rhino.")) {
            binding.kind = "value";
            binding.type = unwrapped.getClass().getName();
        }
    }
}
