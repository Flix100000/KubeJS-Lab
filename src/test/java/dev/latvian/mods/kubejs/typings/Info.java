package dev.latvian.mods.kubejs.typings;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

/** Stand-in for KubeJS' annotation, which is not on the test classpath; same name and value. */
@Retention(RetentionPolicy.RUNTIME)
public @interface Info {
    String value() default "";
}
