import { describe, expect, it } from 'vitest';
import { registryOfName, registryOfType } from './registryHints';

describe('registryOfType', () => {
  it('reads the class out of holders and keys', () => {
    expect(registryOfType('net.minecraft.core.Holder<net.minecraft.world.effect.MobEffect>')).toBe('minecraft:mob_effect');
    expect(registryOfType('net.minecraft.world.item.alchemy.Potion')).toBe('minecraft:potion');
    expect(registryOfType('net.minecraft.resources.ResourceKey<net.minecraft.world.level.biome.Biome>')).toBe('minecraft:worldgen/biome');
    expect(registryOfType('net.minecraft.sounds.SoundEvent')).toBe('minecraft:sound_event');
  });

  it('does not take a class that only starts with the name', () => {
    expect(registryOfType('net.minecraft.world.effect.MobEffectInstance')).toBeNull();
    expect(registryOfType('net.minecraft.world.level.biome.BiomeSource')).toBeNull();
    expect(registryOfType('java.lang.String')).toBeNull();
  });
});

describe('registryOfName', () => {
  it('knows the names fields use', () => {
    expect(registryOfName('effect')).toBe('minecraft:mob_effect');
    expect(registryOfName('soundEvent')).toBe('minecraft:sound_event');
    expect(registryOfName('mob_effect')).toBe('minecraft:mob_effect');
    expect(registryOfName('result')).toBeNull();
  });
});
