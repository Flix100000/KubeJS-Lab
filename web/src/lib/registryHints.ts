// Which registry an id comes from, told by the Java type that takes it or by the name of the field,
// so a field for an effect, a potion or a sound gets a picker of those and not a bare text box.

/** Simple class name → registry. A `Holder<MobEffect>` or `ResourceKey<Biome>` counts as its class. */
const BY_CLASS: Record<string, string> = {
  MobEffect: 'minecraft:mob_effect',
  Potion: 'minecraft:potion',
  SoundEvent: 'minecraft:sound_event',
  ParticleType: 'minecraft:particle_type',
  ParticleOptions: 'minecraft:particle_type',
  Enchantment: 'minecraft:enchantment',
  Attribute: 'minecraft:attribute',
  Biome: 'minecraft:worldgen/biome',
  CreativeModeTab: 'minecraft:creative_mode_tab',
  DamageType: 'minecraft:damage_type',
  PaintingVariant: 'minecraft:painting_variant',
  VillagerProfession: 'minecraft:villager_profession',
  BlockEntityType: 'minecraft:block_entity_type',
  RecipeType: 'minecraft:recipe_type',
  MenuType: 'minecraft:menu',
  Structure: 'minecraft:worldgen/structure',
  PlacedFeature: 'minecraft:worldgen/placed_feature',
  ConfiguredFeature: 'minecraft:worldgen/configured_feature',
  DimensionType: 'minecraft:dimension_type',
};

const CLASS_NAMES = new RegExp(String.raw`\b(${Object.keys(BY_CLASS).join('|')})\b`);

/** The registry for a Java type as reflection or the declarations write it, or null. */
export function registryOfType(type: string): string | null {
  const match = type.match(CLASS_NAMES);
  return match ? BY_CLASS[match[1]] : null;
}

/** Words in a field or method name → registry, in the order they are tried. */
const BY_NAME: [RegExp, string][] = [
  [/effect/i, 'minecraft:mob_effect'],
  [/potion/i, 'minecraft:potion'],
  [/sound/i, 'minecraft:sound_event'],
  [/particle/i, 'minecraft:particle_type'],
  [/enchant/i, 'minecraft:enchantment'],
  [/attribute/i, 'minecraft:attribute'],
  [/biome/i, 'minecraft:worldgen/biome'],
  [/dimension/i, 'minecraft:dimension'],
  [/profession/i, 'minecraft:villager_profession'],
  [/damage_?type/i, 'minecraft:damage_type'],
  [/creative_?tab/i, 'minecraft:creative_mode_tab'],
];

/** The registry a field name points at (`mob_effect`, `soundEvent`, `biome` …), or null. */
export function registryOfName(name: string): string | null {
  for (const [pattern, registry] of BY_NAME) if (pattern.test(name)) return registry;
  return null;
}
