package net.bananemdnsa.kjslab.dump;

import net.neoforged.fml.ModList;
import net.neoforged.neoforgespi.language.IModFileInfo;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * Which mod a Java class ships in, told by the module its jar is loaded as. Lets the wiki show what
 * an addon brings even where KubeJS does not record it (globals, object types, recipe schemas).
 */
final class ModOrigin {
    /** Mods that are the base everything builds on, not an addon that adds something. */
    static final Set<String> BASE = Set.of("minecraft", "neoforge", "kubejs", "rhino", "kjslab");

    private static Map<String, String> modules;

    private ModOrigin() {
    }

    /** The mod id, or null for a class outside any mod (Java itself, libraries). */
    static synchronized String of(Class<?> type) {
        if (type == null) {
            return null;
        }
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
