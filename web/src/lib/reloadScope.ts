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

// Data the game only reads when the world starts (1.21.1's data-driven registries): /reload leaves
// it as it was, only a restart of the game or server brings it in.
const RESTART_DATA = new Set([
  'worldgen', 'dimension', 'dimension_type', 'enchantment', 'enchantment_provider', 'damage_type', 'trim_material',
  'trim_pattern', 'painting_variant', 'jukebox_song', 'banner_pattern', 'wolf_variant', 'chat_type',
]);

/** Whether a saved file only takes effect after a restart: startup scripts and registry data. */
export function needsRestart(path: string): boolean {
  const parts = path.toLowerCase().split('/');
  if (parts[0] === 'startup_scripts') return true;
  if (parts[0] !== 'data' || parts.length < 4) return false;
  // data/<namespace>/<registry>/… and the loader's own data/<namespace>/neoforge/biome_modifier/…
  // (forge/biome_modifier on Forge)
  return RESTART_DATA.has(parts[2]) || ((parts[2] === 'neoforge' || parts[2] === 'forge') && parts[3] === 'biome_modifier');
}
