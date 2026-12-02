// A few of the engine (NeoForge) events worth a rule, by Java class, for the "engine event"
// triggers. Any other class can be typed in. `entity` events speak of the thing the event is
// about (a rule then runs when it is a player); `level` events of the world they happen in.

export interface NativeEvent {
  /** The class as `Java.loadClass` takes it (nested classes after a `$`). */
  className: string;
  kind: 'entity' | 'level';
  /** Key of the readable name in the lang files. */
  key: string;
}

const PKG = 'net.neoforged.neoforge.event';

export const NATIVE_EVENTS: NativeEvent[] = [
  { className: `${PKG}.entity.player.AttackEntityEvent`, kind: 'entity', key: 'attack' },
  { className: `${PKG}.entity.player.ItemFishedEvent`, kind: 'entity', key: 'fished' },
  { className: `${PKG}.entity.player.BonemealEvent`, kind: 'entity', key: 'bonemeal' },
  { className: `${PKG}.entity.player.PlayerXpEvent$PickupXp`, kind: 'entity', key: 'xpPickup' },
  { className: `${PKG}.entity.player.PlayerXpEvent$LevelChange`, kind: 'entity', key: 'levelChange' },
  { className: `${PKG}.entity.living.LivingEntityUseItemEvent$Start`, kind: 'entity', key: 'useStart' },
  { className: `${PKG}.entity.living.LivingEntityUseItemEvent$Finish`, kind: 'entity', key: 'useFinish' },
  { className: `${PKG}.entity.living.LivingDamageEvent$Post`, kind: 'entity', key: 'damaged' },
  { className: `${PKG}.entity.living.LivingHealEvent`, kind: 'entity', key: 'healed' },
  { className: `${PKG}.entity.living.LivingFallEvent`, kind: 'entity', key: 'fall' },
  { className: `${PKG}.entity.living.LivingUseTotemEvent`, kind: 'entity', key: 'totem' },
  { className: `${PKG}.entity.EntityStruckByLightningEvent`, kind: 'entity', key: 'lightning' },
  { className: `${PKG}.entity.EntityMountEvent`, kind: 'entity', key: 'mount' },
  { className: `${PKG}.entity.EntityJoinLevelEvent`, kind: 'entity', key: 'joinLevel' },
  { className: `${PKG}.entity.EntityTeleportEvent$EnderPearl`, kind: 'entity', key: 'enderPearl' },
  { className: `${PKG}.level.BlockEvent$PortalSpawnEvent`, kind: 'level', key: 'portal' },
  { className: `${PKG}.level.BlockEvent$FluidPlaceBlockEvent`, kind: 'level', key: 'fluidPlaces' },
  { className: `${PKG}.level.BlockEvent$BlockToolModificationEvent`, kind: 'level', key: 'toolModifies' },
];

export const nativeEventOf = (className: string) => NATIVE_EVENTS.find((e) => e.className === className.trim());
