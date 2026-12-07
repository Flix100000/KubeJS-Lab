import { describe, expect, it } from 'vitest';
import { takenBy } from './keybind';

describe('keys the game already uses', () => {
  it('names the default use of a plain key', () => {
    expect(takenBy({ key: 'KEY_E', modifier: '' })).toBe('inventory');
    expect(takenBy({ key: 'KEY_3', modifier: '' })).toBe('hotbar');
    expect(takenBy({ key: 'KEY_I', modifier: '' })).toBe('kjslab');
  });

  it('leaves free keys and keys with a modifier alone', () => {
    expect(takenBy({ key: 'KEY_G', modifier: '' })).toBeNull();
    expect(takenBy({ key: 'KEY_E', modifier: 'shift' })).toBeNull();
    expect(takenBy({ key: '', modifier: '' })).toBeNull();
  });
});
