<script lang="ts">
  import EmptyState from '../ui/EmptyState.svelte';
  import Loading from '../ui/Loading.svelte';
  // Names that are missing: objects the pack creates, and anything the game shows as a raw key
  // ("item.kubejs.ruby"). Both languages side by side; saving writes the pack's lang files.
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpText from '../help/HelpText.svelte';
  import { itemIcon } from '../api';
  import { loadRegistry } from '../wiki/data';
  import { langPath, type FoundObject } from './scan';

  interface Props {
    paths: string[];
    read: (path: string) => Promise<string>;
    onchange: (files: { path: string; content: string }[]) => Promise<boolean>;
    /** What the scripts create, with the English name a script gives (`displayName`). */
    created: (FoundObject & { displayName?: string })[];
    onerror: (error: unknown) => void;
  }

  let { paths, read, onchange, created, onerror }: Props = $props();

  interface Row {
    key: string;
    id: string;
    /** From a script's displayName; used when the English field stays empty. */
    hint: string;
    en: string;
    de: string;
    /** The texts as the lang files have them, to see what changed. */
    savedEn: string;
    savedDe: string;
    icon: boolean;
  }

  /** Lang key prefix per registry. */
  const PREFIX: Record<string, string> = {
    'minecraft:item': 'item',
    'minecraft:block': 'block',
    'minecraft:entity_type': 'entity',
    'minecraft:mob_effect': 'effect',
    item: 'item',
    block: 'block',
    entity_type: 'entity',
    mob_effect: 'effect',
    fluid: 'fluid_type',
  };
  const keyOf = (prefix: string, id: string) => {
    const [ns, p] = id.split(':');
    return `${prefix}.${ns}.${p.replace(/\//g, '.')}`;
  };

  let rows = $state<Row[]>([]);
  let loading = $state(true);
  let onlyMissing = $state(true);
  let saving = $state(false);

  async function load() {
    loading = true;
    try {
      const byKey = new Map<string, Row>();
      const add = (key: string, id: string, hint: string, icon: boolean) => {
        if (!byKey.has(key)) byKey.set(key, { key, id, hint, en: '', de: '', savedEn: '', savedDe: '', icon });
        else if (hint && !byKey.get(key)!.hint) byKey.get(key)!.hint = hint;
      };
      for (const c of created) {
        const prefix = PREFIX[c.registry];
        if (prefix) add(keyOf(prefix, c.id), c.id, c.displayName ?? '', c.registry === 'item' || c.registry === 'block');
      }
      // The game shows a raw key where a name is missing.
      for (const registry of ['minecraft:item', 'minecraft:block', 'minecraft:entity_type', 'minecraft:mob_effect']) {
        const contents = await loadRegistry(registry).catch(() => null);
        for (const e of contents?.entries ?? []) {
          const key = keyOf(PREFIX[registry], e.id);
          // Only a name that is the key itself: registries without names in the dump say nothing.
          if (e.name === key) add(key, e.id, '', registry === 'minecraft:item' || registry === 'minecraft:block');
        }
      }
      // What the pack's lang files already say.
      const namespaces = new Set([...byKey.values()].map((r) => r.id.split(':')[0]));
      for (const ns of namespaces) {
        for (const lang of ['en_us', 'de_de'] as const) {
          const path = langPath(ns, lang);
          if (!paths.includes(path)) continue;
          let json: Record<string, string> = {};
          try {
            json = JSON.parse(await read(path));
          } catch {
            continue;
          }
          for (const row of byKey.values()) {
            if (!row.id.startsWith(`${ns}:`) || typeof json[row.key] !== 'string') continue;
            if (lang === 'en_us') row.en = row.savedEn = json[row.key];
            else row.de = row.savedDe = json[row.key];
          }
        }
      }
      rows = [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
    } catch (error) {
      onerror(error);
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    void created;
    void paths;
    load();
  });

  const shown = $derived(onlyMissing ? rows.filter((r) => !(r.savedEn || r.hint) || !r.savedDe || r.en !== r.savedEn || r.de !== r.savedDe) : rows);
  const changed = $derived(rows.filter((r) => r.en !== r.savedEn || r.de !== r.savedDe));

  async function save() {
    if (saving || changed.length === 0) return;
    saving = true;
    try {
      const namespaces = new Set(changed.map((r) => r.id.split(':')[0]));
      const files: { path: string; content: string }[] = [];
      for (const ns of namespaces) {
        for (const lang of ['en_us', 'de_de'] as const) {
          const mine = changed.filter((r) => r.id.startsWith(`${ns}:`) && (lang === 'en_us' ? r.en !== r.savedEn : r.de !== r.savedDe));
          if (mine.length === 0) continue;
          const path = langPath(ns, lang);
          let json: Record<string, string> = {};
          if (paths.includes(path)) json = JSON.parse(await read(path));
          for (const r of mine) {
            const text = (lang === 'en_us' ? r.en : r.de).trim();
            if (text) json[r.key] = text;
            else delete json[r.key];
          }
          files.push({ path, content: `${JSON.stringify(json, null, 2)}\n` });
        }
      }
      // Every language file in one preview.
      if (!(await onchange(files))) return;
      for (const r of changed) {
        r.savedEn = r.en;
        r.savedDe = r.de;
      }
    } catch (error) {
      onerror(error);
    } finally {
      saving = false;
    }
  }
</script>

<div class="lang">
  <HelpText entry={helpFor(['help.objects.lang'])} />
  <div class="bar">
    <label><input type="checkbox" bind:checked={onlyMissing} /> {t('langtool.onlyMissing')}</label>
    <span class="muted">{t('langtool.count', { shown: String(shown.length), total: String(rows.length) })}</span>
    <span class="grow"></span>
    <button type="button" onclick={save} disabled={saving || changed.length === 0}>{t('langtool.save', { count: String(changed.length) })}</button>
  </div>
  {#if loading}<Loading text={t('blocks.loading')} />{/if}
  {#if !loading && rows.length === 0}<EmptyState icon="minecraft:name_tag" title={t('langtool.none')} />{/if}
  <table>
    {#if shown.length}
      <thead><tr><th></th><th>{t('langtool.key')}</th><th>English</th><th>Deutsch</th></tr></thead>
    {/if}
    <tbody>
      {#each shown as row (row.key)}
        <tr class:changed={row.en !== row.savedEn || row.de !== row.savedDe}>
          <td>{#if row.icon}<img src={itemIcon(row.id)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}</td>
          <td><code>{row.key}</code></td>
          <td><input bind:value={row.en} placeholder={row.hint || t('langtool.missing')} class:missing={!row.en && !row.hint} spellcheck="false" /></td>
          <td><input bind:value={row.de} placeholder={t('langtool.missing')} class:missing={!row.de} spellcheck="false" /></td>
        </tr>
      {/each}
    </tbody>
  </table>
  <EffectNote effect="assets" />
</div>

<style>
  .lang {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 0;
    overflow: auto;
    flex: 1;
  }
  .bar {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .grow {
    flex: 1;
  }
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  table {
    border-collapse: collapse;
    width: 100%;
  }
  th {
    text-align: left;
    font-size: 13px;
    color: var(--text-muted);
    font-weight: normal;
    padding: 2px 6px;
  }
  td {
    padding: 2px 6px;
    border-bottom: 1px solid var(--line);
  }
  td img {
    width: 20px;
    height: 20px;
    image-rendering: pixelated;
  }
  td code {
    font-size: 13px;
  }
  td input {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 3px 6px;
  }
  td input.missing {
    border-color: var(--warn);
  }
  tr.changed td:first-child {
    box-shadow: inset 3px 0 var(--brand);
  }
</style>
