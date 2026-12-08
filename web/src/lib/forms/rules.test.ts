import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setMods, setTarget } from '../target';
import { newRule, ruleAt, ruleHead, triggerAvailable, writeRule } from './rules';

afterEach(() => {
  setTarget(DEFAULT_TARGET);
  setMods(null);
});

describe('rules on KubeJS 6', () => {
  it('write the KubeJS 6 event name', () => {
    expect(ruleHead('mobHurt', 'minecraft:zombie')).toBe("EntityEvents.hurt('minecraft:zombie', event => {");
  });

  it('read back what they wrote', () => {
    const rule = newRule('blockPlaced');
    rule.target = 'minecraft:tnt';
    const { code } = writeRule(rule);
    const read = ruleAt(code, 5);
    expect(read?.call.trigger).toBe('blockPlaced');
    expect(read?.call.target).toBe('minecraft:tnt');
  });

  it('offer stage triggers only with GameStages on Forge', () => {
    setMods(['kubejs']);
    expect(triggerAvailable('stageAdded')).toBe(false);
    setMods(['kubejs', 'gamestages']);
    expect(triggerAvailable('stageAdded')).toBe(true);
    setTarget({ minecraft: '1.20.1', loader: 'fabric' });
    expect(triggerAvailable('stageAdded')).toBe(false);
  });
});
