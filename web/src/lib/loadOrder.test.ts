import { describe, expect, it } from 'vitest';
import { firstPriority, lastPriority, positionWith, sortLoadOrder } from './loadOrder';

const files = [
  { path: 'b.js', priority: 0 },
  { path: 'A.js', priority: 0 },
  { path: 'core.js', priority: 10 },
  { path: 'late.js', priority: -5 },
];

describe('load order', () => {
  it('runs a higher priority first and ties by name, ignoring case', () => {
    expect(sortLoadOrder(files).map((f) => f.path)).toEqual(['core.js', 'A.js', 'b.js', 'late.js']);
  });

  it('says where a file would land with another number', () => {
    expect(positionWith(files, 'late.js', 20)).toBe(0);
    expect(positionWith(files, 'core.js', 0)).toBe(2);
    expect(positionWith(files, 'b.js', 0)).toBe(2);
  });

  it('gives a number that is first or last', () => {
    expect(positionWith(files, 'b.js', firstPriority(files, 'b.js'))).toBe(0);
    expect(positionWith(files, 'b.js', lastPriority(files, 'b.js'))).toBe(3);
    expect(firstPriority([{ path: 'a.js', priority: 4 }], 'a.js')).toBe(0);
  });
});
