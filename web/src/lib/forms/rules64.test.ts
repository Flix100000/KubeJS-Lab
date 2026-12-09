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

describe('own commands', () => {
  beforeEach(() => setTarget({ minecraft: '1.20.1', loader: 'forge' }));
  afterEach(() => setTarget(DEFAULT_TARGET));

  it('register a command that runs the rule, with the typed text as {input}', () => {
    const rule: RuleCall = { ...newRule('command'), target: 'greet', actions: [{ kind: 'message', text: 'Hi {input}' }] };
    const { code, missing } = writeRule(rule);
    expect(missing).toBe(false);
    expect(code).toBe(
      [
        'ServerEvents.commandRegistry(event => {',
        '  const { commands: Commands, arguments: Arguments } = event',
        '  const rule = (ctx, input) => {',
        '    const player = ctx.source.player',
        '    if (!player) return',
        String.raw`    const fill = text => text.replace(/\{input\}/g, input)`,
        "    player.tell(fill('Hi {input}'))",
        '  }',
        "  event.register(Commands.literal('greet')",
        '    .requires(source => source.hasPermission(2))',
        "    .executes(ctx => { rule(ctx, ''); return 1 })",
        "    .then(Commands.argument('input', Arguments.GREEDY_STRING.create(event)).executes(ctx => { rule(ctx, Arguments.GREEDY_STRING.getResult(ctx, 'input')); return 1 })))",
        '})',
      ].join('\n'),
    );
    expect(ruleAt(code, 3)!.call).toMatchObject({ trigger: 'command', target: 'greet', actions: [{ kind: 'message', text: 'Hi {input}' }], extra: [] });
    const open = writeRule({ ...rule, trigger: 'publicCommand' }).code;
    expect(open).toContain('source.hasPermission(0)');
    expect(ruleAt(open, 3)!.call.trigger).toBe('publicCommand');
    expect(writeRule({ ...rule, target: '' }).missing).toBe(true);
  });

  it('leave a changed command registration alone', () => {
    const code = writeRule({ ...newRule('command'), target: 'greet', actions: [message] }).code.replace(".executes(ctx => { rule(ctx, ''); return 1 })", '.executes(ctx => 0)');
    expect(ruleAt(code, 3)).toBeNull();
  });

  it('react to /kubejs custom_command with an id', () => {
    const { code, back } = roundTrip('customCommand', 'open_shop', message);
    expect(code.split('\n').slice(0, 4)).toEqual(["ServerEvents.customCommand('open_shop', event => {", '  const player = event.entity', '  if (!player) return', '  if (!player.isPlayer()) return']);
    expect(back).toMatchObject({ trigger: 'customCommand', target: 'open_shop', extra: [] });
  });
});

describe('screen overlays', () => {
  it('paint text, items and boxes and read them back', () => {
    const text = { ...newAction('hudText'), id: 'coins', text: 'Coins: 10', align: 'top_right', color: '#ffaa00', scale: 2 } as RuleCall['actions'][number];
    const item = { ...newAction('hudItem'), id: 'icon', item: 'minecraft:emerald', align: 'bottom_center' } as RuleCall['actions'][number];
    const box = { ...newAction('hudRect'), id: 'bar', w: 80, h: 6, align: 'center' } as RuleCall['actions'][number];
    const off = { ...newAction('hudRemove'), id: 'coins' } as RuleCall['actions'][number];
    const all = newAction('hudRemove');
    const rule: RuleCall = { ...newRule('loggedIn'), actions: [text, item, box, off, all] };
    const { code } = writeRule(rule);
    expect(code).toContain(
      'player.paint({"coins":{"type":"text","text":"Coins: 10","x":4,"y":4,"alignX":"right","alignY":"top","color":"#ffaa00","scale":2,"shadow":true,"draw":"ingame"}})',
    );
    expect(code).toContain('player.paint({"bar":{"type":"rectangle","x":4,"y":4,"w":80,"h":6,"alignX":"center","alignY":"center","color":"#80000000","draw":"ingame"}})');
    expect(code).toContain('player.paint({"*":{"remove":true}})');
    expect(ruleAt(code, 3)!.call).toMatchObject({ actions: [text, item, box, off, all], extra: [] });
  });

  it('keep painter objects the form does not write as they are', () => {
    const code = "PlayerEvents.loggedIn(event => {\n  const player = event.player\n  if (!player) return\n  player.paint({\"a\":{\"type\":\"text\",\"text\":\"x\",\"x\":\"$sw / 2\",\"y\":4}})\n})";
    expect(ruleAt(code, 3)!.call.extra).toHaveLength(1);
  });
});
