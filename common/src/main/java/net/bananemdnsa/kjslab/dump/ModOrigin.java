package net.bananemdnsa.kjslab.dump;

import net.bananemdnsa.kjslab.platform.LoaderHooks;

import java.util.Set;

/**
 * Which mod a Java class ships in, told by the module its jar is loaded as. Lets the wiki show what
 * an addon brings even where KubeJS does not record it (globals, object types, recipe schemas).
 */
final class ModOrigin {
    /** Mods that are the base everything builds on, not an addon that adds something. */
    static final Set<String> BASE = Set.of("minecraft", "forge", "fabricloader", "fabric-api", "architectury",
            "kubejs", "rhino", "kjslab");

    private ModOrigin() {
    }

    /** The mod id, or null for a class outside any mod (Java itself, libraries). */
    static String of(Class<?> type) {
        return type == null ? null : LoaderHooks.modOf(type);
    }

    /** The mod of the first class that comes from an addon rather than the base, or null. */
    static String addonOf(Iterable<Class<?>> types) {
        for (Class<?> type : types) {
            String mod = of(type);
            if (mod != null && !BASE.contains(mod)) {
                return mod;
            }
        }
        return null;
    }
}
