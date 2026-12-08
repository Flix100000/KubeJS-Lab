// Damage types (`data/<ns>/damage_type/<name>.json`) as a form.

type Json = Record<string, unknown>;
const num = (v: unknown, fallback = '') => (typeof v === 'number' ? String(v) : fallback);
const n = (v: string | number) => Number(String(v).replace(',', '.'));
const json = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;

const validId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);

export const damageTypePath = (id: string) => {
  const [ns, name] = id.includes(':') ? id.split(':', 2) : ['kubejs', id];
  return `data/${ns}/damage_type/${name}.json`;
};

export function damageTypeIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/damage_type\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export const SCALING = ['never', 'when_caused_by_living_non_player', 'always'] as const;
export const DAMAGE_EFFECTS = ['hurt', 'thorns', 'drowning', 'burning', 'poking', 'freezing'] as const;
export const DEATH_MESSAGES = ['default', 'fall_variants', 'intentional_game_design'] as const;

export interface DamageType {
  id: string;
  messageId: string;
  exhaustion: string;
  scaling: (typeof SCALING)[number];
  effects: (typeof DAMAGE_EFFECTS)[number];
  deathMessage: (typeof DEATH_MESSAGES)[number];
}

export const newDamageType = (): DamageType => ({ id: 'kubejs:', messageId: '', exhaustion: '0.1', scaling: 'when_caused_by_living_non_player', effects: 'hurt', deathMessage: 'default' });

export function readDamageType(id: string, b: Json | null): DamageType {
  const d = { ...newDamageType(), id };
  if (!b) return d;
  d.messageId = typeof b.message_id === 'string' ? b.message_id : '';
  d.exhaustion = num(b.exhaustion, d.exhaustion);
  if (SCALING.includes(b.scaling as DamageType['scaling'])) d.scaling = b.scaling as DamageType['scaling'];
  if (DAMAGE_EFFECTS.includes(b.effects as DamageType['effects'])) d.effects = b.effects as DamageType['effects'];
  if (DEATH_MESSAGES.includes(b.death_message_type as DamageType['deathMessage'])) d.deathMessage = b.death_message_type as DamageType['deathMessage'];
  return d;
}

export function damageTypeMissing(d: DamageType): string[] {
  const missing: string[] = [];
  if (!validId(d.id)) missing.push('id');
  if (!/^[A-Za-z0-9_.]+$/.test(d.messageId)) missing.push('messageId');
  return missing;
}

export function writeDamageType(d: DamageType, before: Json | null): string {
  const out: Json = { ...(before ?? {}), message_id: d.messageId, exhaustion: n(d.exhaustion) || 0, scaling: d.scaling };
  if (d.effects !== 'hurt') out.effects = d.effects;
  else delete out.effects;
  if (d.deathMessage !== 'default') out.death_message_type = d.deathMessage;
  else delete out.death_message_type;
  return json(out);
}
