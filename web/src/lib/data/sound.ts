// "New sound": an Ogg file as a sound the game knows, and optionally a music disc that plays it.
//
//   assets/<ns>/sounds/<name>.ogg               the sound (uploaded)
//   assets/<ns>/sounds.json                     makes <ns>:<name> a sound (/playsound, rules)
//   data/<ns>/jukebox_song/<name>.json          the song a disc plays (title, length)
//   startup_scripts/music_discs.js              the disc item (`jukeboxPlayable`)
//
// The song names the sound directly ({ sound_id }), so no sound event has to be registered.
//
// Minecraft 1.20 has no jukebox songs: the startup script registers the sound event and a
// `music_disc` item that plays it for a number of seconds, and the title the jukebox shows is the
// disc's `.desc` text in the lang file, which takes the song file's place.
import { isLegacy } from '../target';

type Json = Record<string, unknown>;

export interface Sound {
  id: string;
  /** Long sounds (music) are streamed instead of loaded whole. */
  music: boolean;
  disc: boolean;
  /** What a jukebox shows, e.g. "Artist - Title". */
  title: string;
  seconds: number;
  /** Redstone signal of a comparator next to the jukebox, 1–15. */
  comparator: number;
  /** The vanilla disc picture the new disc uses. */
  look: string;
}

export const DISC_SCRIPT = 'startup_scripts/music_discs.js';
/** Vanilla discs whose picture a new disc can borrow. */
export const DISC_LOOKS = ['13', 'cat', 'blocks', 'chirp', 'far', 'mall', 'mellohi', 'stal', 'strad', 'ward', '11', 'wait', 'otherside', 'pigstep', '5', 'relic', 'creator', 'precipice'];

const split = (id: string) => (id.includes(':') ? id.split(':', 2) : ['kubejs', id]);
export const soundsJsonPath = (namespace: string) => `assets/${namespace}/sounds.json`;
export const oggPath = (id: string) => `assets/${split(id)[0]}/sounds/${split(id)[1]}.ogg`;
/** The disc item: `kubejs:x_disc` is created as `x_disc`, other namespaces keep theirs. */
export const discId = (id: string) => (split(id)[0] === 'kubejs' ? `${split(id)[1]}_disc` : `${id}_disc`);
/** The disc's full item id. */
const discItem = (id: string) => (discId(id).includes(':') ? discId(id) : `kubejs:${discId(id)}`);
/** Where the song is: its jukebox song file, or on 1.20 the lang file with the disc's title. */
export const songPath = (id: string) =>
  isLegacy() ? `assets/${split(discItem(id))[0]}/lang/en_us.json` : `data/${split(id)[0]}/jukebox_song/${split(id)[1]}.json`;
/** The lang key of a 1.20 disc's title. */
const descKey = (id: string) => `item.${split(discItem(id))[0]}.${split(discItem(id))[1]}.desc`;

export function songIdOf(path: string): string | null {
  const m = path.match(/^data\/([^/]+)\/jukebox_song\/(.+)\.json$/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export const validSoundId = (id: string) => /^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(id);

export const newSound = (): Sound => ({ id: 'kubejs:', music: true, disc: true, title: '', seconds: 0, comparator: 15, look: '13' });

const parse = (text: string | null): Json | null => {
  if (!text?.trim()) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});

export function readSound(id: string, before: { sounds: string | null; song: string | null; script: string | null }): Sound {
  const s = { ...newSound(), id };
  const entry = obj(parse(before.sounds)?.[split(id)[1]]);
  const first = Array.isArray(entry.sounds) ? entry.sounds[0] : undefined;
  s.music = typeof first === 'object' && first !== null ? (first as Json).stream === true : !Object.keys(entry).length;
  if (isLegacy()) return readLegacyDisc(s, before);
  const song = parse(before.song);
  s.disc = !!song;
  if (song) {
    const description = obj(song.description);
    s.title = typeof description.text === 'string' ? description.text : '';
    if (typeof song.length_in_seconds === 'number') s.seconds = song.length_in_seconds;
    if (typeof song.comparator_output === 'number') s.comparator = song.comparator_output;
  }
  const look = before.script?.match(new RegExp(`\\.create\\('${escape(discId(id))}'\\).*?\\.texture\\('minecraft:item/music_disc_([a-z0-9_]+)'\\)`));
  if (look) s.look = look[1];
  return s;
}

function readLegacyDisc(s: Sound, before: { song: string | null; script: string | null }): Sound {
  const line = before.script?.match(new RegExp(`\\.create\\('${escape(discId(s.id))}', 'music_disc'\\)(.*)$`, 'm'))?.[1];
  s.disc = !!line;
  if (!line) return s;
  const song = line.match(/\.song\('[^']*', (\d+(?:\.\d+)?)\)/);
  if (song) s.seconds = Number(song[1]);
  const output = line.match(/\.analogOutput\((\d+)\)/);
  if (output) s.comparator = Number(output[1]);
  const look = line.match(/\.texture\('minecraft:item\/music_disc_([a-z0-9_]+)'\)/);
  if (look) s.look = look[1];
  const title = parse(before.song)?.[descKey(s.id)];
  if (typeof title === 'string') s.title = title;
  return s;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const text = (j: unknown) => `${JSON.stringify(j, null, 2)}\n`;
const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** The disc as one line of a startup script. */
export function discLine(s: Sound): string {
  if (isLegacy()) {
    const seconds = Math.max(1, Math.round(Number(s.seconds)) || 1);
    const output = Math.max(0, Math.min(15, Math.round(Number(s.comparator)) || 0));
    return `event.create(${quote(discId(s.id))}, 'music_disc').song(${quote(s.id)}, ${seconds}).analogOutput(${output}).texture(${quote(`minecraft:item/music_disc_${s.look}`)}).displayName('Music Disc')`;
  }
  return `event.create(${quote(discId(s.id))}).jukeboxPlayable(${quote(s.id)}).maxStackSize(1).rarity('rare').texture(${quote(`minecraft:item/music_disc_${s.look}`)}).displayName('Music Disc')`;
}

/** The startup script with the disc: its line replaced if it is there, else a new block at the end. */
export function withDisc(script: string | null, s: Sound): string {
  const out = withLine(script, 'item', discId(s.id), discLine(s));
  // 1.20 discs play a registered sound event.
  return isLegacy() ? withLine(out, 'sound_event', s.id, `event.create(${quote(s.id)})`) : out;
}

/** The script with a `create` line for the id: replaced if it is there, else a new registry block at the end. */
function withLine(script: string | null, registry: string, id: string, line: string): string {
  const existing = new RegExp(`^([ \\t]*)event\\.create\\('${escape(id)}'[,)].*$`, 'm');
  if (script && existing.test(script)) return script.replace(existing, (_m, indent: string) => indent + line);
  const block = `StartupEvents.registry('${registry}', event => {\n  ${line}\n})\n`;
  return script?.trim() ? `${script.replace(/\s*$/, '')}\n\n${block}` : block;
}

/** The text files to write (the sound itself is uploaded on its own). */
export function writeSound(s: Sound, before: { sounds: string | null; song: string | null; script: string | null }): { path: string; content: string }[] {
  const [ns, name] = split(s.id);
  const sounds = { ...(parse(before.sounds) ?? {}) };
  sounds[name] = { ...obj(sounds[name]), sounds: [{ name: s.id, stream: s.music }] };
  const files = [{ path: soundsJsonPath(ns), content: text(sounds) }];
  if (s.disc && isLegacy()) {
    const lang = { ...(parse(before.song) ?? {}) };
    lang[descKey(s.id)] = s.title.trim() || name;
    files.push({ path: songPath(s.id), content: text(lang) }, { path: DISC_SCRIPT, content: withDisc(before.script, s) });
  } else if (s.disc) {
    const song = {
      ...(parse(before.song) ?? {}),
      sound_event: { sound_id: s.id },
      description: { text: s.title.trim() || name },
      length_in_seconds: Math.max(1, Math.round(Number(s.seconds) * 10) / 10 || 1),
      comparator_output: Math.max(0, Math.min(15, Math.round(Number(s.comparator)) || 0)),
    };
    files.push({ path: songPath(s.id), content: text(song) }, { path: DISC_SCRIPT, content: withDisc(before.script, s) });
  }
  return files;
}

/**
 * The length of an Ogg Vorbis file in seconds, from its own headers: the sample rate in the
 * identification header and the sample position of the last page. Null if it is no Ogg Vorbis.
 */
export function oggSeconds(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const at = (i: number, text: string) => [...text].every((c, k) => bytes[i + k] === c.charCodeAt(0));
  let rate = 0;
  for (let i = 0; i < Math.min(bytes.length - 16, 512); i++) {
    if (bytes[i] === 1 && at(i + 1, 'vorbis')) {
      rate = view.getUint32(i + 12, true);
      break;
    }
  }
  if (!rate) return null;
  for (let i = bytes.length - 14; i >= 0; i--) {
    if (!at(i, 'OggS')) continue;
    const samples = Number(view.getBigInt64(i + 6, true));
    return samples > 0 ? Math.round((samples / rate) * 10) / 10 : null;
  }
  return null;
}
