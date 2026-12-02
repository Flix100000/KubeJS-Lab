import { describe, expect, it } from 'vitest';
import { canReloadScriptsOnly } from './reloadScope';

describe('canReloadScriptsOnly', () => {
  it('accepts a script of live events in server_scripts', () => {
    expect(canReloadScriptsOnly('server_scripts/rules.js', "PlayerEvents.loggedIn(e => {});\nBlockEvents.broken(e => {});\nServerEvents.tick(() => {});")).toBe(true);
  });

  it('wants a full reload when data is read', () => {
    expect(canReloadScriptsOnly('server_scripts/r.js', "ServerEvents.recipes(e => {});")).toBe(false);
    expect(canReloadScriptsOnly('server_scripts/r.js', "PlayerEvents.loggedIn(e => {});\nServerEvents.tags('item', e => {});")).toBe(false);
    expect(canReloadScriptsOnly('server_scripts/c.js', "ServerEvents.commandRegistry(e => {});")).toBe(false);
  });

  it('wants a full reload for a file that listens to nothing, or is not a server script', () => {
    expect(canReloadScriptsOnly('server_scripts/lib.js', 'const a = 1;')).toBe(false);
    expect(canReloadScriptsOnly('client_scripts/x.js', 'PlayerEvents.tick(() => {});')).toBe(false);
    expect(canReloadScriptsOnly('startup_scripts/x.js', 'ItemEvents.modification(() => {});')).toBe(false);
  });
});
