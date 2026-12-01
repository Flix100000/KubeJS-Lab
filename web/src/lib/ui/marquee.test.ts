import { describe, expect, it } from 'vitest';
import { marqueeTiming } from './marquee';

describe('marqueeTiming', () => {
  it('does nothing for text that fits (or is off by a rounding pixel)', () => {
    expect(marqueeTiming(0)).toBeNull();
    expect(marqueeTiming(1)).toBeNull();
    expect(marqueeTiming(-20)).toBeNull();
  });

  it('slides exactly as far as the text is too wide', () => {
    expect(marqueeTiming(120.4)?.shift).toBe(-121);
  });

  it('moves at about 40 px a second', () => {
    expect(marqueeTiming(160)?.seconds).toBe(4);
  });

  it('takes at least 1.5 s and at most 8 s', () => {
    expect(marqueeTiming(5)?.seconds).toBe(1.5);
    expect(marqueeTiming(2000)?.seconds).toBe(8);
  });
});
