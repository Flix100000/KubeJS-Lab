package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.rhino.Context;
import dev.latvian.mods.rhino.util.HideFromJS;
import dev.latvian.mods.rhino.util.RemapForJS;
import dev.latvian.mods.rhino.util.RemapPrefixForJS;

import java.lang.annotation.Annotation;
import java.lang.reflect.Constructor;
import java.lang.reflect.Executable;
import java.lang.reflect.Field;
import java.lang.reflect.GenericArrayType;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.Parameter;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.lang.reflect.TypeVariable;
import java.lang.reflect.WildcardType;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * Describes Java classes the way KubeJS scripts see them: public members only, hidden ones left
 * out, renamed ones under their script name. Plain reflection, so it can be tested without a game.
 */
public final class ClassReflector {
    /** Packages whose classes are shown as names only and never opened up: the JDK and libraries. */
    private static final List<String> LEAF_PACKAGES = List.of(
            "java.", "javax.", "jdk.", "sun.", "com.sun.", "kotlin.", "scala.", "org.slf4j.", "org.apache.",
            "org.jetbrains.", "org.joml.", "org.lwjgl.", "io.netty.", "it.unimi.dsi.fastutil.", "com.google.",
            "com.mojang.datafixers.", "com.mojang.serialization.", "com.mojang.brigadier.", "com.mojang.blaze3d.",
            "org.spongepowered.", "cpw.mods.", "net.neoforged.fml.", "net.neoforged.bus.");

    private ClassReflector() {
    }

    public record Param(String name, String type) {
    }

    /**
     * @param property   for getters and setters: the property name scripts may use instead
     * @param isAbstract no body: an interface with one such method takes a JS function
     * @param info       the description KubeJS gives the method with {@code @Info}, or null
     */
    public record MethodEntry(String name, boolean isStatic, List<Param> params, String returns, boolean varargs,
                              String property, boolean isAbstract, String info) {
    }

    public record FieldEntry(String name, String type, boolean isStatic, boolean isFinal) {
    }

    /**
     * @param kind      class, interface, enum, record or annotation
     * @param error     set when the class could not be looked into (e.g. a missing dependency)
     */
    public record ClassEntry(String name, String packageName, String simpleName, String kind, boolean isAbstract,
                             List<String> typeParams, String superclass, List<String> interfaces,
                             List<String> enumConstants, List<MethodEntry> constructors, List<FieldEntry> fields,
                             List<MethodEntry> methods, String mod, String error) {
    }

    /** True for classes that are listed but not opened up: libraries, arrays, primitives, lambdas. */
    public static boolean isLeaf(Class<?> type) {
        if (type.isPrimitive() || type.isArray() || type.isSynthetic() || type.isAnonymousClass()
                || type.isLocalClass() || type.isHidden()) {
            return true;
        }
        String name = type.getName();
        return LEAF_PACKAGES.stream().anyMatch(name::startsWith);
    }

    /**
     * All classes reachable from the roots through supertypes and public member signatures, in the
     * order found, at most {@code max}.
     *
     * @param describe turns a class into its entry; also reports the classes it refers to
     * @return the entries, and whether the limit cut the walk short
     */
    public static Walk walk(Collection<Class<?>> roots, int max, Function<Class<?>, ClassEntry> describe) {
        Map<String, ClassEntry> found = new LinkedHashMap<>();
        Deque<Class<?>> queue = new ArrayDeque<>();
        Set<Class<?>> seen = new LinkedHashSet<>();
        for (Class<?> root : roots) {
            enqueue(root, queue, seen);
        }
        boolean truncated = false;
        while (!queue.isEmpty()) {
            if (found.size() >= max) {
                truncated = true;
                break;
            }
            Class<?> type = queue.poll();
            found.put(type.getName(), describe.apply(type));
            for (Class<?> next : referenced(type)) {
                enqueue(next, queue, seen);
            }
        }
        return new Walk(found, truncated);
    }

    public record Walk(Map<String, ClassEntry> classes, boolean truncated) {
    }

    private static void enqueue(Class<?> type, Deque<Class<?>> queue, Set<Class<?>> seen) {
        while (type.isArray()) {
            type = type.getComponentType();
        }
        if (!isLeaf(type) && seen.add(type)) {
            queue.add(type);
        }
    }

    /** The classes a class mentions in its supertypes and public signatures. */
    static Set<Class<?>> referenced(Class<?> type) {
        Set<Class<?>> out = new LinkedHashSet<>();
        try {
            collect(type.getGenericSuperclass(), out);
            for (Type face : type.getGenericInterfaces()) {
                collect(face, out);
            }
            for (Field field : visibleFields(type)) {
                collect(field.getGenericType(), out);
            }
            for (Executable executable : visibleExecutables(type)) {
                for (Type parameter : executable.getGenericParameterTypes()) {
                    collect(parameter, out);
                }
                if (executable instanceof Method method) {
                    collect(method.getGenericReturnType(), out);
                }
            }
            for (Class<?> nested : type.getClasses()) {
                out.add(nested);
            }
        } catch (LinkageError | RuntimeException e) {
            // A signature names a class that is missing on this side; what was found still counts.
        }
        return out;
    }

    private static void collect(Type type, Set<Class<?>> out) {
        if (type == null) {
            return;
        }
        if (type instanceof Class<?> c) {
            out.add(c);
        } else if (type instanceof ParameterizedType p) {
            collect(p.getRawType(), out);
            for (Type argument : p.getActualTypeArguments()) {
                collect(argument, out);
            }
        } else if (type instanceof GenericArrayType a) {
            collect(a.getGenericComponentType(), out);
        } else if (type instanceof WildcardType w) {
            Arrays.stream(w.getUpperBounds()).forEach(bound -> collect(bound, out));
            Arrays.stream(w.getLowerBounds()).forEach(bound -> collect(bound, out));
        }
        // Type variables stay names; their bounds are reached through the class declaring them.
    }

    /** @param mod the mod the class comes from, or null */
    public static ClassEntry describe(Class<?> type, String mod) {
        String packageName = type.getPackageName();
        String simpleName = packageName.isEmpty() ? type.getName() : type.getName().substring(packageName.length() + 1);
        String kind = type.isAnnotation() ? "annotation" : type.isInterface() ? "interface"
                : type.isEnum() ? "enum" : type.isRecord() ? "record" : "class";
        List<String> typeParams = Arrays.stream(type.getTypeParameters()).map(TypeVariable::getName).toList();
        try {
            String prefix = remapPrefix(type);
            String superclass = type.getGenericSuperclass() == null || type.getSuperclass() == Object.class
                    ? null : type.getGenericSuperclass().getTypeName();
            List<String> interfaces = Arrays.stream(type.getGenericInterfaces()).map(Type::getTypeName).toList();
            List<String> constants = type.isEnum()
                    ? Arrays.stream(type.getEnumConstants()).map(constant -> ((Enum<?>) constant).name()).toList()
                    : List.of();

            List<MethodEntry> constructors = new ArrayList<>();
            List<MethodEntry> methods = new ArrayList<>();
            for (Executable executable : visibleExecutables(type)) {
                if (executable instanceof Constructor<?> constructor) {
                    constructors.add(method("new", false, constructor, "", null, false));
                } else if (executable instanceof Method m) {
                    String name = scriptName(m.getName(), m.getAnnotation(RemapForJS.class), prefix);
                    methods.add(method(name, Modifier.isStatic(m.getModifiers()), m,
                            m.getGenericReturnType().getTypeName(), property(name, m), Modifier.isAbstract(m.getModifiers())));
                }
            }
            methods.sort(Comparator.comparing(MethodEntry::name).thenComparingInt(m -> m.params().size()));

            List<FieldEntry> fields = new ArrayList<>();
            for (Field field : visibleFields(type)) {
                if (field.isEnumConstant()) {
                    continue;
                }
                int modifiers = field.getModifiers();
                fields.add(new FieldEntry(scriptName(field.getName(), field.getAnnotation(RemapForJS.class), prefix),
                        field.getGenericType().getTypeName(), Modifier.isStatic(modifiers), Modifier.isFinal(modifiers)));
            }
            fields.sort(Comparator.comparing(FieldEntry::name));

            return new ClassEntry(type.getName(), packageName, simpleName, kind, Modifier.isAbstract(type.getModifiers()),
                    typeParams, superclass, interfaces, constants, constructors, fields, methods, mod, null);
        } catch (LinkageError | RuntimeException e) {
            return new ClassEntry(type.getName(), packageName, simpleName, kind, Modifier.isAbstract(type.getModifiers()),
                    typeParams, null, List.of(), List.of(), List.of(), List.of(), List.of(), mod,
                    e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    private static MethodEntry method(String name, boolean isStatic, Executable executable, String returns, String property,
                                      boolean isAbstract) {
        List<Param> params = new ArrayList<>();
        Parameter[] parameters = executable.getParameters();
        Type[] types = executable.getGenericParameterTypes();
        // Inner-class constructors and the like can report fewer generic types than parameters.
        boolean generic = types.length == parameters.length;
        // Rhino fills in a leading Context itself; scripts never pass it.
        int first = parameters.length > 0 && Context.class.isAssignableFrom(parameters[0].getType()) ? 1 : 0;
        for (int i = first; i < parameters.length; i++) {
            Parameter parameter = parameters[i];
            String type = generic ? types[i].getTypeName() : parameter.getType().getTypeName();
            params.add(new Param(parameter.isNamePresent() ? parameter.getName() : null, type));
        }
        return new MethodEntry(name, isStatic, params, returns, executable.isVarArgs(), property, isAbstract, info(executable));
    }

    /** KubeJS' description annotation, found by name so the reflector also runs without KubeJS. */
    private static final String INFO = "dev.latvian.mods.kubejs.typings.Info";

    /** The text of KubeJS' {@code @Info} on a method, on one line, or null when there is none. */
    private static String info(Executable executable) {
        for (Annotation annotation : executable.getAnnotations()) {
            if (!annotation.annotationType().getName().equals(INFO)) {
                continue;
            }
            try {
                Object value = annotation.annotationType().getMethod("value").invoke(annotation);
                return value instanceof String text && !text.isBlank() ? text.strip().replaceAll("\\s+", " ") : null;
            } catch (ReflectiveOperationException e) {
                return null;
            }
        }
        return null;
    }

    /** Public, declared here, not synthetic or bridge, not hidden from scripts. */
    private static List<Executable> visibleExecutables(Class<?> type) {
        List<Executable> out = new ArrayList<>();
        // Scripts cannot create abstract classes or interfaces, so their constructors are left out.
        if (!Modifier.isAbstract(type.getModifiers())) {
            for (Constructor<?> constructor : type.getDeclaredConstructors()) {
                if (visible(constructor.getModifiers(), constructor.isSynthetic())
                        && !constructor.isAnnotationPresent(HideFromJS.class)) {
                    out.add(constructor);
                }
            }
        }
        for (Method method : type.getDeclaredMethods()) {
            if (visible(method.getModifiers(), method.isSynthetic() || method.isBridge())
                    && !method.isAnnotationPresent(HideFromJS.class)) {
                out.add(method);
            }
        }
        return out;
    }

    private static List<Field> visibleFields(Class<?> type) {
        List<Field> out = new ArrayList<>();
        for (Field field : type.getDeclaredFields()) {
            if (visible(field.getModifiers(), field.isSynthetic()) && !field.isAnnotationPresent(HideFromJS.class)) {
                out.add(field);
            }
        }
        return out;
    }

    private static boolean visible(int modifiers, boolean synthetic) {
        return Modifier.isPublic(modifiers) && !synthetic;
    }

    /** Mixin interfaces mark their methods with a prefix (KubeJS uses "kjs$") that scripts leave off. */
    private static String remapPrefix(Class<?> type) {
        RemapPrefixForJS prefix = type.getAnnotation(RemapPrefixForJS.class);
        return prefix == null ? null : prefix.value();
    }

    private static String scriptName(String name, RemapForJS remap, String prefix) {
        if (remap != null) {
            return remap.value();
        }
        if (prefix != null && name.startsWith(prefix)) {
            return name.substring(prefix.length());
        }
        return name;
    }

    /** Rhino lets scripts use getFoo()/isFoo() as "foo" and setFoo(x) as "foo = x". */
    private static String property(String name, Method method) {
        int count = method.getParameterCount();
        if (count > 0 && Context.class.isAssignableFrom(method.getParameterTypes()[0])) {
            count--;
        }
        if (count == 0 && method.getReturnType() != void.class) {
            if (name.length() > 3 && name.startsWith("get") && Character.isUpperCase(name.charAt(3))) {
                return decapitalize(name.substring(3));
            }
            if (name.length() > 2 && name.startsWith("is") && Character.isUpperCase(name.charAt(2))
                    && (method.getReturnType() == boolean.class || method.getReturnType() == Boolean.class)) {
                return decapitalize(name.substring(2));
            }
        }
        if (count == 1 && name.length() > 3 && name.startsWith("set") && Character.isUpperCase(name.charAt(3))) {
            return decapitalize(name.substring(3));
        }
        return null;
    }

    private static String decapitalize(String name) {
        return Character.toLowerCase(name.charAt(0)) + name.substring(1);
    }
}
