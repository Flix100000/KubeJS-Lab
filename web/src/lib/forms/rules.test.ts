import { describe, expect, it } from 'vitest';
import { newRule, ruleAt, ruleHead, writeRule } from './rules';

describe('rules on engine events', () => {
  it('writes an engine event about a player', () => {
    const rule = newRule('nativeEntity');
    rule.target = 'net.neoforged.neoforge.event.entity.player.AttackEntityEvent';
    rule.actions = [{ kind: 'message', text: 'Careful!' }];
    const { code, missing } = writeRule(rule);
    expect(code.split('\n')[0]).toBe("NativeEvents.onEvent(Java.loadClass('net.neoforged.neoforge.event.entity.player.AttackEntityEvent'), event => {");
    expect(code).toContain('  const player = event.entity');
    expect(code).toContain('  if (!player.isPlayer() || !player.server) return');
    expect(missing).toBe(false);
  });

  it('still reads rules written before the client-side check', () => {
    const old = [
      "NativeEvents.onEvent(Java.loadClass('net.neoforged.neoforge.event.entity.player.AttackEntityEvent'), event => {",
      '  const player = event.entity',
      '  if (!player) return',
      '  if (!player.isPlayer()) return',
      "  player.tell('Hi')",
      '})',
    ].join('\n');
    expect(ruleAt(old, 3)?.call.trigger).toBe('nativeEntity');
  });

  it('writes an engine event in the world without a player', () => {
    const rule = newRule('nativeLevel');
    rule.target = 'net.neoforged.neoforge.event.level.BlockEvent$PortalSpawnEvent';
    const { code } = writeRule(rule);
    expect(code).toContain('  const server = event.level.server');
    expect(code).toContain('  if (!server) return');
    expect(code).not.toContain('player.');
  });

  it('is incomplete without a class', () => {
    const rule = newRule('nativeEntity');
    rule.actions = [{ kind: 'message', text: 'Hi' }];
    expect(writeRule(rule).missing).toBe(true);
  });

  it('reads back what it wrote', () => {
    for (const trigger of ['nativeEntity', 'nativeLevel'] as const) {
      const rule = newRule(trigger);
      rule.target = 'net.neoforged.neoforge.event.entity.EntityMountEvent';
      rule.actions = [{ kind: trigger === 'nativeLevel' ? 'broadcast' : 'message', text: 'Hi' }];
      const { code } = writeRule(rule);
      const read = ruleAt(code, 3);
      expect(read?.call.trigger).toBe(trigger);
      expect(read?.call.target).toBe('net.neoforged.neoforge.event.entity.EntityMountEvent');
      expect(writeRule(read!.call).code).toBe(code);
    }
  });

  it('does not take an ordinary rule for an engine rule', () => {
    const plain = newRule('loggedIn');
    plain.actions = [{ kind: 'message', text: 'Hi' }];
    const { code } = writeRule(plain);
    expect(ruleAt(code, 3)?.call.trigger).toBe('loggedIn');
    expect(ruleHead('loggedIn', '')).toBe('PlayerEvents.loggedIn(event => {');
  });
});
