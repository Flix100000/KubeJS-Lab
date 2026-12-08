package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.kubejs.registry.BuilderType;
import dev.latvian.mods.kubejs.registry.RegistryInfo;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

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
        for (RegistryInfo<?> info : infos()) {
            List<TypeEntry> types = new ArrayList<>();
            for (BuilderType<?> type : info.types.values()) {
                types.add(new TypeEntry(type.type(), type.builderClass().getName(), ModOrigin.of(type.builderClass())));
            }
            if (types.isEmpty()) {
                continue;
            }
            // KubeJS 6 names types without a namespace ("sword"); create(name) without one makes
            // the first registered type unless one was marked as the default.
            BuilderType<?> fallback = info.getDefaultType();
            types.sort(Comparator.comparing(TypeEntry::type));
            registries.add(new RegistryEntry(info.key.location().toString(),
                    fallback == null ? null : fallback.type(), types));
        }
        registries.sort(Comparator.comparing(RegistryEntry::registry));
        return new Builders(registries);
    }

    /** The builder classes, so the class dump describes their methods. */
    public static Set<Class<?>> builderClasses() {
        Set<Class<?>> classes = new LinkedHashSet<>();
        for (RegistryInfo<?> info : infos()) {
            for (BuilderType<?> type : info.types.values()) {
                classes.add(type.builderClass());
            }
        }
        return classes;
    }

    private static List<RegistryInfo<?>> infos() {
        try {
            synchronized (RegistryInfo.MAP) {
                return new ArrayList<>(RegistryInfo.MAP.values());
            }
        } catch (RuntimeException | LinkageError e) {
            // Without KubeJS' registry info there is nothing to offer; the rest of the dump stays.
            return List.of();
        }
    }
}
