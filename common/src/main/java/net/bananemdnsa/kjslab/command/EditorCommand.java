package net.bananemdnsa.kjslab.command;

import com.mojang.brigadier.context.CommandContext;
import net.bananemdnsa.kjslab.EditorPermissions;
import net.bananemdnsa.kjslab.net.EditorNetwork;
import net.bananemdnsa.kjslab.net.ServerTunnel;
import net.bananemdnsa.kjslab.web.DirectWeb;
import net.bananemdnsa.kjslab.web.EditorApi;
import net.bananemdnsa.kjslab.web.EditorHttpServer;
import net.minecraft.ChatFormatting;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.commands.arguments.ResourceLocationArgument;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.HoverEvent;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.projectile.ProjectileUtil;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.EntityHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;
import net.neoforged.neoforge.event.RegisterCommandsEvent;
import net.neoforged.neoforge.network.PacketDistributor;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * {@code /kjslab}: tells the calling player's game to start its local web server and show a
 * link. Works the same in singleplayer and on a dedicated server, since the editor reaches the
 * server through the player's connection.
 * <p>
 * {@code /kjslab web}: a link to the dedicated server's own web port, if an admin turned it on.
 * Also works from the server console, which gets full access.
 */
public final class EditorCommand {
    private EditorCommand() {
    }

    public static void register(RegisterCommandsEvent event) {
        event.getDispatcher().register(Commands.literal("kjslab")
                .requires(EditorCommand::mayUse)
                .executes(EditorCommand::open)
                .then(Commands.literal("web").executes(EditorCommand::openWeb))
                .then(Commands.literal("here")
                        .executes(context -> here(context, false))
                        .then(Commands.literal("look").executes(context -> here(context, true))))
                .then(Commands.literal("inspect")
                        .then(Commands.argument("id", ResourceLocationArgument.id())
                                .executes(context -> inspect(context, ResourceLocationArgument.getId(context, "id"))))));
    }

    /** Players with any editor permission, and the console (which only has the web link). */
    private static boolean mayUse(CommandSourceStack source) {
        ServerPlayer player = source.getPlayer();
        if (player == null) {
            return source.hasPermission(Commands.LEVEL_OWNERS);
        }
        return EditorPermissions.of(player).any();
    }

    private static int open(CommandContext<CommandSourceStack> context) {
        CommandSourceStack source = context.getSource();
        ServerPlayer player = source.getPlayer();
        if (player == null) {
            source.sendFailure(Component.translatable("kjslab.command.playerOnly"));
            return 0;
        }
        // The web server runs in the player's game, so the mod must be installed there too.
        if (!player.connection.hasChannel(EditorNetwork.OpenEditor.TYPE)) {
            source.sendFailure(Component.translatable("kjslab.command.clientMissing"));
            return 0;
        }
        EditorApi api = ServerTunnel.api();
        if (api != null) {
            api.logOpen(player.getGameProfile().getName(), player.getUUID(), "open");
        }
        PacketDistributor.sendToPlayer(player, new EditorNetwork.OpenEditor(""));
        return 1;
    }

    /**
     * {@code /kjslab here}: opens the editor on the page of what the player holds, or if the hands
     * are empty what they look at. {@code /kjslab here look} always takes what they look at.
     */
    private static int here(CommandContext<CommandSourceStack> context, boolean lookOnly) {
        CommandSourceStack source = context.getSource();
        ServerPlayer player = source.getPlayer();
        if (player == null) {
            source.sendFailure(Component.translatable("kjslab.command.playerOnly"));
            return 0;
        }
        if (!player.connection.hasChannel(EditorNetwork.OpenEditor.TYPE)) {
            source.sendFailure(Component.translatable("kjslab.command.clientMissing"));
            return 0;
        }
        ResourceLocation target = target(player, lookOnly);
        if (target == null) {
            source.sendFailure(Component.translatable("kjslab.here.nothing"));
            return 0;
        }
        return inspect(context, target);
    }

    /** {@code /kjslab inspect <id>}: opens the editor on the page of one item, block or mob. */
    private static int inspect(CommandContext<CommandSourceStack> context, ResourceLocation target) {
        CommandSourceStack source = context.getSource();
        ServerPlayer player = source.getPlayer();
        if (player == null) {
            source.sendFailure(Component.translatable("kjslab.command.playerOnly"));
            return 0;
        }
        if (!player.connection.hasChannel(EditorNetwork.OpenEditor.TYPE)) {
            source.sendFailure(Component.translatable("kjslab.command.clientMissing"));
            return 0;
        }
        EditorApi api = ServerTunnel.api();
        if (api != null) {
            api.logOpen(player.getGameProfile().getName(), player.getUUID(), "inspect " + target);
        }
        PacketDistributor.sendToPlayer(player,
                new EditorNetwork.OpenEditor("#/inspect/" + URLEncoder.encode(target.toString(), StandardCharsets.UTF_8)));
        return 1;
    }

    /** The item in a hand, a mob or a dropped item or block in view: whatever is closest to the eyes. */
    private static ResourceLocation target(ServerPlayer player, boolean lookOnly) {
        if (!lookOnly) {
            ItemStack held = player.getMainHandItem().isEmpty() ? player.getOffhandItem() : player.getMainHandItem();
            if (!held.isEmpty()) {
                return BuiltInRegistries.ITEM.getKey(held.getItem());
            }
        }
        double reach = 8.0;
        Vec3 eye = player.getEyePosition();
        Vec3 view = player.getViewVector(1.0F);
        Vec3 end = eye.add(view.scale(reach));
        HitResult block = player.pick(reach, 1.0F, false);
        EntityHitResult entity = ProjectileUtil.getEntityHitResult(player, eye, end,
                player.getBoundingBox().expandTowards(view.scale(reach)).inflate(1.0),
                candidate -> !candidate.isSpectator() && candidate.isPickable(), reach * reach);
        double blockDistance = block.getType() == HitResult.Type.BLOCK ? block.getLocation().distanceToSqr(eye) : Double.MAX_VALUE;
        if (entity != null && eye.distanceToSqr(entity.getLocation()) < blockDistance) {
            if (entity.getEntity() instanceof ItemEntity dropped && !dropped.getItem().isEmpty()) {
                return BuiltInRegistries.ITEM.getKey(dropped.getItem().getItem());
            }
            return BuiltInRegistries.ENTITY_TYPE.getKey(entity.getEntity().getType());
        }
        if (block instanceof BlockHitResult hit && hit.getType() == HitResult.Type.BLOCK) {
            return BuiltInRegistries.BLOCK.getKey(player.level().getBlockState(hit.getBlockPos()).getBlock());
        }
        return null;
    }

    private static int openWeb(CommandContext<CommandSourceStack> context) {
        CommandSourceStack source = context.getSource();
        ServerPlayer player = source.getPlayer();
        EditorHttpServer.Identity who = player == null
                ? EditorHttpServer.Identity.CONSOLE
                : new EditorHttpServer.Identity(player.getUUID(), player.getGameProfile().getName());
        String url = DirectWeb.link(who);
        if (url == null) {
            source.sendFailure(Component.translatable("kjslab.web.off"));
            return 0;
        }
        EditorApi api = ServerTunnel.api();
        if (api != null) {
            api.logOpen(who.name(), who.player(), "open web");
        }
        Component link = Component.literal(url).withStyle(style -> style
                .withColor(ChatFormatting.AQUA)
                .withUnderlined(true)
                .withClickEvent(new ClickEvent(ClickEvent.Action.OPEN_URL, url))
                .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT,
                        Component.translatable("kjslab.command.open.hover"))));
        // Only to whoever asked, never broadcast to other admins: the link carries the token.
        source.sendSuccess(() -> Component.translatable("kjslab.web.link", link), false);
        return 1;
    }
}
