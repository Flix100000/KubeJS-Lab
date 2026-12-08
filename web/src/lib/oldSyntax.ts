// Hints for code written for another KubeJS: the `onEvent('recipes', …)` listener of KubeJS 5,
// and data components (`'minecraft:stick[…]'`) that only Minecraft 1.21 reads; 1.20 items carry
// NBT. Pure text matching; the caller checks the replacements against the events the game has.

export type OldSyntaxIssue =
  | { kind: 'onEvent'; start: number; end: number; oldName: string; replacement: string | null; call: string | null }
  | { kind: 'components'; start: number; end: number };

/**
 * Old event names and what they became. `ServerEvents.tags` takes the registry as its first
 * argument, so those entries carry it. Only names whose KubeJS 6 form takes the same callback.
 */
const EVENTS: Record<string, { call: string; args?: string }> = {
  recipes: { call: 'ServerEvents.recipes' },
  'server.load': { call: 'ServerEvents.loaded' },
  'server.tick': { call: 'ServerEvents.tick' },
  'level.tick': { call: 'LevelEvents.tick' },
  'player.logged_in': { call: 'PlayerEvents.loggedIn' },
  'player.logged_out': { call: 'PlayerEvents.loggedOut' },
  'player.tick': { call: 'PlayerEvents.tick' },
  'player.chat': { call: 'PlayerEvents.chat' },
  'item.right_click': { call: 'ItemEvents.rightClicked' },
  'item.crafted': { call: 'ItemEvents.crafted' },
  'item.pickup': { call: 'ItemEvents.pickedUp' },
  'block.right_click': { call: 'BlockEvents.rightClicked' },
  'block.break': { call: 'BlockEvents.broken' },
  'block.place': { call: 'BlockEvents.placed' },
  'entity.death': { call: 'EntityEvents.death' },
  'entity.spawned': { call: 'EntityEvents.spawned' },
  'tags.items': { call: 'ServerEvents.tags', args: "'item'" },
  'tags.blocks': { call: 'ServerEvents.tags', args: "'block'" },
  'tags.fluids': { call: 'ServerEvents.tags', args: "'fluid'" },
  'tags.entity_types': { call: 'ServerEvents.tags', args: "'entity_type'" },
};

export function oldSyntaxIssues(text: string): OldSyntaxIssue[] {
  const out: OldSyntaxIssue[] = [];

  for (const m of text.matchAll(/\bonEvent\s*\(\s*(['"])([^'"\n]+)\1\s*,\s*/g)) {
    const known = EVENTS[m[2]];
    out.push({
      kind: 'onEvent',
      start: m.index!,
      end: m.index! + m[0].length,
      oldName: m[2],
      replacement: known ? `${known.call}(${known.args ? `${known.args}, ` : ''}` : null,
      call: known?.call.split('.').slice(0, 2).join('.') ?? null,
    });
  }

  // Items with data components: '2x minecraft:stick[…]', Item.of('id', '[…]').
  const components = [/(['"])(?:\d+x\s+)?[a-z0-9_.-]+:[a-z0-9_/.-]+\[/g, /\bItem\.of\(\s*(['"])[^'"\n]+\1\s*,\s*(?:\d+\s*,\s*)?(['"])\[/g];
  for (const re of components) for (const m of text.matchAll(re)) out.push({ kind: 'components', start: m.index!, end: m.index! + m[0].length });
  return out.sort((a, b) => a.start - b.start);
}
