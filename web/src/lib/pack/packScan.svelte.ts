// One scan of the pack's files, shared by the main menu's numbers and the search: whoever needs
// it first starts it, a new file list starts it again, everyone else reads the result.
import { scanPack, type PackCard } from './scan';

export const packScan = $state<{ cards: PackCard[] | null }>({ cards: null });

let scannedFor: string[] | null = null;
let running = 0;

/** Scans unless this exact file list was scanned already (or is being scanned). */
export function ensurePackScan(paths: string[], read: (path: string) => Promise<string>): void {
  if (paths === scannedFor || paths.length === 0) return;
  scannedFor = paths;
  const run = ++running;
  scanPack(paths, read)
    .then((cards) => {
      if (run === running) packScan.cards = cards;
    })
    .catch(() => {});
}
