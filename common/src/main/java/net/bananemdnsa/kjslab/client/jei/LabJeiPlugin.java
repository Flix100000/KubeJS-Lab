package net.bananemdnsa.kjslab.client.jei;

import mezz.jei.api.IModPlugin;
import mezz.jei.api.JeiPlugin;
import mezz.jei.api.runtime.IJeiRuntime;
import net.bananemdnsa.kjslab.KjsLab;
import net.minecraft.resources.ResourceLocation;

/**
 * Lets the inspector key work over an item in JEI. Only loaded by JEI itself, so a game without
 * JEI never touches this class (or the JEI API it names).
 */
@JeiPlugin
public final class LabJeiPlugin implements IModPlugin {
    static volatile IJeiRuntime runtime;

    @Override
    public ResourceLocation getPluginUid() {
        return ResourceLocation.fromNamespaceAndPath(KjsLab.MOD_ID, "jei");
    }

    @Override
    public void onRuntimeAvailable(IJeiRuntime jeiRuntime) {
        runtime = jeiRuntime;
    }

    @Override
    public void onRuntimeUnavailable() {
        runtime = null;
    }
}
