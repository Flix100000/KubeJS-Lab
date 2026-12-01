// The small, mostly-for-fun facts on the main menu: the pack in numbers, a greeting, the day count.
import type { PackCard } from '../pack/scan';

export interface PackStats {
  /** Items, blocks and other things the pack registers. */
  objects: number;
  /** Recipes added, changed or removed. */
  recipes: number;
  /** Rules (event reactions). */
  rules: number;
  /** Script files under kubejs/. */
  scripts: number;
}

export function packStats(cards: PackCard[], paths: string[]): PackStats {
  const count = (section: PackCard['section']) => cards.filter((c) => c.section === section).length;
  return {
    objects: count('objects'),
    recipes: count('recipes'),
    rules: count('rules'),
    scripts: paths.filter((p) => p.endsWith('.js')).length,
  };
}

export type GreetingPart = 'morning' | 'day' | 'evening' | 'night';

/** Which greeting fits the hour (0–23): morning 5–10, day 11–17, evening 18–22, night otherwise. */
export function greetingPart(hour: number): GreetingPart {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 18) return 'day';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

const DAY = 24 * 60 * 60 * 1000;

/** "Day N" like the game's day counter: day 1 is the day of the first visit (local calendar days). */
export function dayNumber(firstVisit: number, now: number): number {
  const start = new Date(firstVisit);
  const today = new Date(now);
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(1, Math.round((b - a) / DAY) + 1);
}

export interface Ago {
  value: number;
  unit: 'minute' | 'hour' | 'day' | 'week';
}

/** How long ago, in the largest whole unit (at least a minute), for Intl.RelativeTimeFormat. */
export function ago(at: number, now: number): Ago {
  const minutes = Math.max(1, Math.floor((now - at) / 60000));
  if (minutes < 60) return { value: minutes, unit: 'minute' };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { value: hours, unit: 'hour' };
  const days = Math.floor(hours / 24);
  if (days < 7) return { value: days, unit: 'day' };
  return { value: Math.floor(days / 7), unit: 'week' };
}
