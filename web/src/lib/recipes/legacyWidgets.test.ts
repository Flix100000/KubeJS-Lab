import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_TARGET, setTarget } from '../target';
import { legacyDefinition, widgetFor } from './model';
import type { RecipeKey } from '../wiki/data';

const key = (component: string): RecipeKey => ({ names: ['x'], component, role: 'other', optional: false, excluded: false });

afterEach(() => setTarget(DEFAULT_TARGET));

describe('KubeJS 6 recipe components', () => {
  it('turns its names into KubeJS 7 definitions', () => {
    expect(legacyDefinition('input_item')).toBe('ingredient');
    expect(legacyDefinition('output_item[]')).toEqual({ type: 'list', component: 'item_stack' });
    expect(legacyDefinition('input_item_pattern_key')).toEqual({ type: 'pattern', component: 'ingredient' });
    expect(legacyDefinition('{input_fluid|input_item}')).toBe('fluid_ingredient');
    expect(legacyDefinition('registry_element{minecraft:block}')).toBe('registry_element{minecraft:block}');
  });

  it('gives the forms the right widgets', () => {
    setTarget({ minecraft: '1.20.1', kubejs: 6, loader: 'forge' });
    const none = new Set<string>();
    expect(widgetFor(key('output_item'), none)).toEqual({ kind: 'item' });
    expect(widgetFor(key('input_item[]'), none)).toEqual({ kind: 'list', of: { kind: 'ingredient', pick: 'item' } });
    expect(widgetFor(key('string[]'), none)).toEqual({ kind: 'list', of: { kind: 'text' } });
    expect(widgetFor(key('input_item_pattern_key'), none)).toEqual({ kind: 'pattern', of: { kind: 'ingredient', pick: 'item' } });
    expect(widgetFor(key('ticks'), none)).toMatchObject({ kind: 'number', integer: true });
    expect(widgetFor(key('registry_element{minecraft:mob_effect}'), none)).toEqual({ kind: 'ingredient', pick: 'other', registry: 'minecraft:mob_effect' });
  });
});
