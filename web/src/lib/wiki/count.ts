// A count beside a sidebar entry. Until a part has loaded (or when it could not load), a 0 would
// read as "the pack has none", so it shows … instead.

export type PartState = 'loading' | 'loaded' | 'failed';

export function countLabel(n: number, state: PartState): number | '…' {
  return state === 'loaded' ? n : '…';
}
