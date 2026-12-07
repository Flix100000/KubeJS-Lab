// What the signed-in player may do. Only used to hide or disable what would be refused anyway:
// the server checks every request itself, on the real path.

export type Area = 'startup' | 'server' | 'client' | 'other';

export interface Me {
  name: string;
  wiki: boolean;
  read: boolean;
  write: Area[];
  reload: boolean;
  /** Read the game's own configs and logs. */
  game?: boolean;
  /** Counts the game's finished reloads (also /reload typed in the console). */
  reloads?: number;
}

/** Same split as the server's: by top folder below kubejs/. */
export function areaOf(path: string): Area {
  const top = path.split('/')[0].toLowerCase();
  if (top === 'startup_scripts') return 'startup';
  if (top === 'server_scripts' || top === 'data') return 'server';
  if (top === 'client_scripts' || top === 'assets') return 'client';
  return 'other';
}

export function canWrite(me: Me | null, path: string): boolean {
  return me !== null && me.write.includes(areaOf(path));
}

/** Creating at the top of kubejs/ may land in any area, depending on the name; the server decides. */
export function canCreateIn(me: Me | null, folder: string): boolean {
  if (me === null) return false;
  return folder === '' ? me.write.length > 0 : canWrite(me, `${folder}/x`);
}
