import { describe, expect, it } from 'vitest';
import type { PackCard } from '../pack/scan';
import { dayNumber, greetingPart, packStats } from './hubStats';

const card = (section: PackCard['section']): PackCard => ({ section, kind: 'x', title: '', path: 'a.js', line: 1 });

describe('packStats', () => {
  it('counts cards per section and script files', () => {
    const cards = [card('objects'), card('objects'), card('recipes'), card('rules'), card('tags')];
    const paths = ['startup_scripts/items.js', 'server_scripts/recipes.js', 'assets/kubejs/lang/en_us.json'];
    expect(packStats(cards, paths)).toEqual({ objects: 2, recipes: 1, rules: 1, scripts: 2 });
  });

  it('is all zero for an empty pack', () => {
    expect(packStats([], [])).toEqual({ objects: 0, recipes: 0, rules: 0, scripts: 0 });
  });
});

describe('greetingPart', () => {
  it.each([
    [4, 'night'],
    [5, 'morning'],
    [10, 'morning'],
    [11, 'day'],
    [17, 'day'],
    [18, 'evening'],
    [22, 'evening'],
    [23, 'night'],
    [0, 'night'],
  ])('hour %i is %s', (hour, part) => {
    expect(greetingPart(hour)).toBe(part);
  });
});

describe('dayNumber', () => {
  it('is day 1 on the first visit, even late in the evening', () => {
    expect(dayNumber(new Date(2026, 11, 1, 23, 50).getTime(), new Date(2026, 11, 1, 23, 59).getTime())).toBe(1);
  });

  it('counts calendar days, not 24-hour spans', () => {
    expect(dayNumber(new Date(2026, 11, 1, 23, 50).getTime(), new Date(2026, 11, 2, 0, 5).getTime())).toBe(2);
    expect(dayNumber(new Date(2026, 10, 20, 12).getTime(), new Date(2026, 11, 1, 9).getTime())).toBe(12);
  });

  it('never goes below 1 when the clock moved back', () => {
    expect(dayNumber(new Date(2026, 11, 5).getTime(), new Date(2026, 11, 1).getTime())).toBe(1);
  });
});
