package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.kubejs.registry.BuilderType;
import dev.latvian.mods.kubejs.registry.BuilderTypeRegistryHandler;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import net.minecraft.resources.ResourceKey;

/**
 * What {@code StartupEvents.registry('item', event => event.create('x', 'sword'))} can create: per
 * registry the builder types KubeJS and its addons offer, with the class each {@code create} returns.
 * The startup forms are built from those classes' methods.
 */
public final class BuilderDump {
    private BuilderDump() {
    }

    /** One kind of object a registry event can create, e.g. {@code kubejs:sword}. */
    /** @param mod the mod its builder class ships in, e.g. an addon that adds the type; null if unknown */
    public record TypeEntry(String type, String builderClass, String mod) {
    }

    /**
     * The builder types of one registry. {@code defaultType} is the one {@code create(name)}
     * makes without a type argument.
     */
    public record RegistryEntry(String registry, String defaultType, List<TypeEntry> types) {
    }

    public record Builders(List<RegistryEntry> registries) {
    }

    public static Builders builders() {
        List<RegistryEntry> registries = new ArrayList<>();
        for (Map.Entry<ResourceKey<?>, BuilderTypeRegistryHandler.Info<?>> entry : info().entrySet()) {
            BuilderTypeRegistryHandler.Info<?> info = entry.getValue();
            List<TypeEntry> types = new ArrayList<>();
            for (BuilderType<?> type : info.types()) {
                types.add(new TypeEntry(type.type().toString(), type.builderClass().getName(), ModOrigin.of(type.builderClass())));
            }
            BuilderType<?> fallback = info.defaultType();
            // create(name) without a type makes the default one; it is not always among the named types.
            if (fallback != null && types.stream().noneMatch(t -> t.type().equals(fallback.type().toString()))) {
                types.add(new TypeEntry(fallback.type().toString(), fallback.builderClass().getName(), ModOrigin.of(fallback.builderClass())));
            }
            if (types.isEmpty()) {
                continue;
            }
            types.sort(Comparator.comparing(TypeEntry::type));
            registries.add(new RegistryEntry(entry.getKey().location().toString(),
                    fallback == null ? null : fallback.type().toString(), types));
        }
        registries.sort(Comparator.comparing(RegistryEntry::registry));
        return new Builders(registries);
    }

    /** The builder classes, so the class dump describes their methods. */
    public static Set<Class<?>> builderClasses() {
        Set<Class<?>> classes = new LinkedHashSet<>();
        for (BuilderTypeRegistryHandler.Info<?> info : info().values()) {
            for (BuilderType<?> type : info.types()) {
                classes.add(type.builderClass());
            }
            if (info.defaultType() != null) {
                classes.add(info.defaultType().builderClass());
            }
        }
        return classes;
    }

    private static Map<ResourceKey<?>, BuilderTypeRegistryHandler.Info<?>> info() {
        try {
            return BuilderTypeRegistryHandler.INFO.get();
        } catch (RuntimeException | LinkageError e) {
            // Without KubeJS' builder registry there is nothing to offer; the rest of the dump stays.
            return Map.of();
        }
    }
}
