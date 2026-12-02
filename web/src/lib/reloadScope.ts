// Whether a server script can be tried with the quick "reload scripts only" instead of a full
// /reload. KubeJS then runs the server scripts again, which replaces what they listen to, but
// recipes, tags, loot tables and commands are only read in a full reload. So only a file that
// does nothing but listen to things happening in the game (a player, item, block, entity, world,
// the server starting or ticking) qualifies; anything else, or a file that listens to nothing,
// takes the full reload.

const LIVE_GROUPS = new Set(['PlayerEvents', 'ItemEvents', 'BlockEvents', 'EntityEvents', 'LevelEvents', 'NetworkEvents']);
const LIVE_SERVER_EVENTS = new Set(['loaded', 'unloaded', 'tick']);

export function canReloadScriptsOnly(path: string, text: string): boolean {
  if (path.split('/')[0].toLowerCase() !== 'server_scripts') return false;
  const events = [...text.matchAll(/\b([A-Z][A-Za-z]*Events)\.([a-zA-Z]+)\s*\(/g)];
  if (events.length === 0) return false;
  return events.every(([, group, event]) => LIVE_GROUPS.has(group) || (group === 'ServerEvents' && LIVE_SERVER_EVENTS.has(event)));
}
