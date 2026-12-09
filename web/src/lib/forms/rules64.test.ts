import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setTarget } from '../target';
import { hasKey } from '../i18n.svelte';
import { TRIGGERS, newAction, newRule, ruleAt, writeRule, type RuleCall, type TriggerId } from './rules';

const broadcast = { ...newAction('broadcast'), text: 'hi' } as RuleCall['actions'][number];
const message = { ...newAction('message'), text: 'hi' } as RuleCall['actions'][number];

function roundTrip(trigger: TriggerId, target: string, action = broadcast) {
  const rule: RuleCall = { ...newRule(trigger), target, actions: [action] };
  const { code, missing } = writeRule(rule);
  const back = ruleAt(code, 3)?.call;
  return { code, missing, back };
}

describe('KubeJS 6 rule triggers', () => {
  beforeEach(() => setTarget({ minecraft: '1.20.1', loader: 'fabric' }));
  afterEach(() => setTarget(DEFAULT_TARGET));

  it('run on the server clock every few seconds', () => {
    const { code, missing, back } = roundTrip('serverTick', '5');
    expect(missing).toBe(false);
    expect(code.split('\n').slice(0, 3)).toEqual(['ServerEvents.tick(event => {', '  const server = event.server', '  if (server.tickCount % 100 !== 0) return']);
    expect(back).toMatchObject({ trigger: 'serverTick', target: '5', extra: [] });
  });

  it('check a world once a second, with or without a dimension', () => {
    const one = roundTrip('levelTick', 'minecraft:the_nether');
    expect(one.code).toContain("if (String(event.level.dimension) !== 'minecraft:the_nether') return");
    expect(one.back).toMatchObject({ trigger: 'levelTick', target: 'minecraft:the_nether', extra: [] });
    expect(roundTrip('levelTick', '').back).toMatchObject({ trigger: 'levelTick', target: '', extra: [] });
    expect(roundTrip('levelLoaded', 'minecraft:overworld').back).toMatchObject({ trigger: 'levelLoaded', target: 'minecraft:overworld' });
    expect(roundTrip('serverUnloaded', '').back).toMatchObject({ trigger: 'serverUnloaded' });
  });

  it('need a detector id and a channel name', () => {
    expect(roundTrip('detectorPowered', '').missing).toBe(true);
    const det = roundTrip('detectorPowered', 'door');
    expect(det.code.split('\n')[0]).toBe("BlockEvents.detectorPowered('door', event => {");
    expect(det.back).toMatchObject({ trigger: 'detectorPowered', target: 'door', extra: [] });
    expect(roundTrip('dataReceived', '', message).missing).toBe(true);
    const data = roundTrip('dataReceived', 'open_menu', message);
    expect(data.code.split('\n')[0]).toBe("NetworkEvents.dataReceived('open_menu', event => {");
    expect(data.back).toMatchObject({ trigger: 'dataReceived', target: 'open_menu', actions: [message] });
  });

  it('read first clicks, picked up items and chat decoration back', () => {
    expect(roundTrip('itemFirstLeftClicked', 'minecraft:stick', message).back).toMatchObject({ trigger: 'itemFirstLeftClicked', target: 'minecraft:stick' });
    expect(roundTrip('itemFirstRightClicked', '', message).back).toMatchObject({ trigger: 'itemFirstRightClicked' });
    expect(roundTrip('pickedUpAfter', 'minecraft:diamond', message).back).toMatchObject({ trigger: 'pickedUpAfter', target: 'minecraft:diamond' });
    expect(roundTrip('chatDecorated', 'hello', message).back).toMatchObject({ trigger: 'chatDecorated', target: 'hello', extra: [] });
  });

  it('have a label and a help text for every trigger', () => {
    const missing = Object.keys(TRIGGERS).filter((id) => !hasKey(`rule.trigger.${id}`) || !hasKey(`help.rule.trigger.${id}`));
    expect(missing).toEqual([]);
  });
});
