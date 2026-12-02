<script lang="ts">
  // The header comments of a script as switches: only with some mods, off, and where in the
  // order of its folder it runs. The result is written into the open file's text as comments, so
  // it stays an ordinary script that works without Lab.
  import { onMount } from 'svelte';
  import FormShell from './ui/FormShell.svelte';
  import EffectNote from './help/EffectNote.svelte';
  import HelpText from './help/HelpText.svelte';
  import HelpButton from './help/HelpButton.svelte';
  import HelpToggle from './help/HelpToggle.svelte';
  import { t } from './i18n.svelte';
  import { helpFor } from './help.svelte';
  import { listFiles, readFile } from './api';
  import { loadMeta } from './wiki/data';
  import { headerValues, withHeader } from './scriptHeaders';
  import { firstPriority, lastPriority, positionWith, sortLoadOrder, type OrderEntry } from './loadOrder';

  interface Props {
    /** The file, relative to kubejs/. */
    path: string;
    /** Its text as the editor has it now. */
    text: string;
    onapply: (text: string) => void;
    onclose: () => void;
  }

  let { path, text, onapply, onclose }: Props = $props();

  // Mounted fresh per open: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = text;
  const folder = path.split('/')[0];
  const startup = folder.toLowerCase() === 'startup_scripts';
  const h = (key: string) => helpFor([`help.scriptOptions.${key}`]);

  const number = (value: string | undefined) => (value !== undefined && /^-?\d+$/.test(value) ? parseInt(value, 10) : 0);
  const required = headerValues(start, 'requires');

  let ignored = $state(headerValues(start, 'ignored').at(-1) === 'true' || headerValues(start, 'ignore').at(-1) === 'true');
  let priority = $state(number(headerValues(start, 'priority').at(-1)));
  let clientOnly = $state(required.includes('client'));
  let mods = $state<string[]>(required.filter((m) => m !== 'client'));
  let adding = $state('');
  let installed = $state<string[]>([]);
  let others = $state<(OrderEntry & { ignored: boolean })[]>([]);
  let loaded = $state(false);

  onMount(async () => {
    const [meta, files] = await Promise.all([loadMeta().catch(() => null), listFiles().catch(() => [])]);
    installed = (meta?.mods ?? []).map((m) => m.id).sort();
    const same = files.filter((f) => !f.dir && f.path.endsWith('.js') && f.path.split('/')[0] === folder && f.path !== path).slice(0, 150);
    const read = await Promise.all(
      same.map(async (f) => {
        const content = await readFile(f.path).then((r) => r.content).catch(() => '');
        return { path: f.path, priority: number(headerValues(content, 'priority').at(-1)), ignored: headerValues(content, 'ignored').at(-1) === 'true' || headerValues(content, 'ignore').at(-1) === 'true' };
      }),
    );
    others = read;
    loaded = true;
  });

  const entries = $derived<OrderEntry[]>(others.filter((o) => !o.ignored));
  const position = $derived(positionWith(entries, path, priority));
  const order = $derived(sortLoadOrder([...entries, { path, priority }]));
  const name = (p: string) => p.slice(folder.length + 1);

  function addMod() {
    const id = adding.trim().toLowerCase();
    if (/^\w+$/.test(id) && id !== 'client' && !mods.includes(id)) mods = [...mods, id];
    adding = '';
  }

  const result = $derived.by(() => {
    let out = start;
    out = withHeader(out, 'priority', priority === 0 ? [] : [String(priority)]);
    out = withHeader(out, 'ignore', []);
    out = withHeader(out, 'ignored', ignored ? ['true'] : []);
    return withHeader(out, 'requires', [...mods, ...(clientOnly ? ['client'] : [])]);
  });
  const changed = $derived(result !== start);

  function apply() {
    onapply(result);
    onclose();
  }
</script>

<FormShell mode="overlay" icon="minecraft:comparator" title={t('scriptOptions.title')} text={name(path)} {onclose} size="wide">
  <div class="form-tools"><HelpToggle /></div>
  <HelpText entry={h('intro')} />

  <label class="field">
    <span class="label">{t('scriptOptions.ignored')} <HelpButton entry={h('ignored')} /></span>
    <input type="checkbox" bind:checked={ignored} />
    <HelpText entry={h('ignored')} />
  </label>

  <div class="field top">
    <span class="label">{t('scriptOptions.requires')} <HelpButton entry={h('requires')} /></span>
    <div class="column">
      {#each mods as mod (mod)}
        <span class="row">
          <code class="grow">{mod}{installed.length > 0 && !installed.includes(mod) ? ` · ${t('scriptOptions.notInstalled')}` : ''}</code>
          <button type="button" class="quiet small" aria-label={t('scriptOptions.removeMod')} onclick={() => (mods = mods.filter((m) => m !== mod))}>×</button>
        </span>
      {/each}
      <span class="row">
        <input
          list="installed-mods"
          bind:value={adding}
          placeholder={t('scriptOptions.addMod')}
          spellcheck="false"
          onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addMod())}
        />
        <button type="button" class="quiet small" onclick={addMod} disabled={adding.trim() === ''}>＋</button>
      </span>
      <datalist id="installed-mods">{#each installed as id (id)}<option value={id}></option>{/each}</datalist>
    </div>
    <HelpText entry={h('requires')} />
  </div>

  <label class="field">
    <span class="label">{t('scriptOptions.clientOnly')} <HelpButton entry={h('clientOnly')} /></span>
    <input type="checkbox" bind:checked={clientOnly} />
    <HelpText entry={h('clientOnly')} />
  </label>

  <h3>{t('scriptOptions.order')}</h3>
  <div class="field">
    <span class="label">{t('scriptOptions.priority')} <HelpButton entry={h('priority')} /></span>
    <span class="row">
      <input class="num" type="number" step="1" bind:value={priority} aria-label={t('scriptOptions.priority')} />
      <button type="button" class="quiet small" onclick={() => (priority = firstPriority(entries, path))}>{t('scriptOptions.first')}</button>
      <button type="button" class="quiet small" onclick={() => (priority = lastPriority(entries, path))}>{t('scriptOptions.last')}</button>
      <button type="button" class="quiet small" onclick={() => (priority = 0)} disabled={priority === 0}>{t('scriptOptions.default')}</button>
    </span>
    <HelpText entry={h('priority')} />
  </div>

  {#if !loaded}
    <p class="hint">{t('scriptOptions.loading')}</p>
  {:else if ignored}
    <p class="hint">{t('scriptOptions.offNote')}</p>
  {:else}
    <p class="hint">{t('scriptOptions.position', { position: String(position + 1), count: String(order.length) })}</p>
    <ol class="order">
      {#each order as entry (entry.path)}
        <li class:me={entry.path === path}>
          <span class="num">{entry.priority}</span>
          <span class="file">{entry.path === path ? `${name(entry.path)} ←` : name(entry.path)}</span>
        </li>
      {/each}
    </ol>
    {#if others.some((o) => o.ignored)}<p class="hint">{t('scriptOptions.ignoredOthers', { count: String(others.filter((o) => o.ignored).length) })}</p>{/if}
  {/if}

  <EffectNote effect={startup ? 'restart' : 'reload'} />

  {#snippet footer()}
    <button type="button" class="secondary" onclick={onclose}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={!changed}>{t('scriptOptions.apply')}</button>
  {/snippet}
</FormShell>

<style>
  .grow {
    flex: 1;
  }
  .order {
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
    max-height: 220px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .order li {
    display: flex;
    gap: 12px;
    padding: 4px 10px;
    border-top: 1px solid var(--line);
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
    font-size: 13px;
  }
  .order li:first-child {
    border-top: none;
  }
  .order li.me {
    background: var(--brand-soft, rgba(150, 100, 220, 0.18));
    font-weight: 600;
  }
  .order .num {
    width: 3.5em;
    text-align: right;
    color: var(--text-muted);
  }
  .order .file {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
