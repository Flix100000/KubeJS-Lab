<script lang="ts">
  // All settings in one searchable dialog. Changes apply at once and are remembered in this browser;
  // the server's own values (config file) are shown read-only.
  import { getServerSettings, type ServerSettings } from './api';
  import { locale, setLangMode, t, type LangMode } from './i18n.svelte';
  import { help, helpFor, setHelpLevel, type HelpLevel } from './help.svelte';
  import HelpButton from './help/HelpButton.svelte';
  import HelpText from './help/HelpText.svelte';
  import { chordOf, DEFAULTS, parseChord, resetSettings, saveSettings, settings, type Settings } from './settings.svelte';

  let { onclose }: { onclose: () => void } = $props();

  type Item =
    | { key: keyof Settings; kind: 'bool' }
    | { key: keyof Settings; kind: 'number'; min: number; max: number; step?: number }
    | { key: keyof Settings; kind: 'text' }
    | { key: keyof Settings; kind: 'chord' }
    | { key: keyof Settings; kind: 'select'; options: string[] };

  const GROUPS: { id: string; items: Item[] }[] = [
    {
      id: 'ui',
      items: [
        { key: 'packName', kind: 'text' },
        { key: 'uiFontSize', kind: 'number', min: 10, max: 20 },
        { key: 'preview', kind: 'select', options: ['always', 'never'] },
      ],
    },
    {
      id: 'editor',
      items: [
        { key: 'editorFontSize', kind: 'number', min: 9, max: 30 },
        { key: 'tabSize', kind: 'select', options: ['2', '4'] },
        { key: 'wordWrap', kind: 'bool' },
        { key: 'minimap', kind: 'bool' },
        { key: 'formatOnSave', kind: 'bool' },
        { key: 'autosave', kind: 'select', options: ['off', 'delay', 'blur'] },
        { key: 'autosaveDelay', kind: 'number', min: 500, max: 60000, step: 500 },
        { key: 'hoverDelay', kind: 'number', min: 0, max: 3000, step: 50 },
        { key: 'suggestDelay', kind: 'number', min: 0, max: 2000, step: 10 },
        { key: 'typeChecks', kind: 'bool' },
        { key: 'syntaxChecks', kind: 'bool' },
        { key: 'gameChecks', kind: 'bool' },
        { key: 'newJsInBlocks', kind: 'bool' },
      ],
    },
    {
      id: 'keys',
      items: [
        { key: 'keyForm', kind: 'chord' },
        { key: 'keyPicker', kind: 'chord' },
        { key: 'keySaveReload', kind: 'chord' },
        { key: 'keySearch', kind: 'chord' },
      ],
    },
    {
      id: 'forms',
      items: [
        { key: 'recipeNamespace', kind: 'text' },
        { key: 'recipesFile', kind: 'text' },
        { key: 'removalsFile', kind: 'text' },
        { key: 'tagsFile', kind: 'text' },
        { key: 'pickerTab', kind: 'select', options: ['auto', 'item', 'block', 'fluid', 'entity', 'tag'] },
      ],
    },
  ];

  let query = $state('');
  let recording = $state<keyof Settings | null>(null);
  let server = $state<ServerSettings | null>(null);
  $effect(() => {
    getServerSettings()
      .then((s) => (server = s))
      .catch(() => (server = null));
  });

  const label = (key: string) => t(`settings.${key}` as 'settings.uiFontSize');
  const optionLabel = (key: string, value: string) => t(`settings.opt.${key}.${value}` as 'settings.opt.preview.always');
  /** Search over the label and the explanation, in the current language. */
  const visible = (key: string) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const text = `${label(key)} ${helpFor([`help.settings.${key}`])?.text ?? ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  function set(key: keyof Settings, value: unknown) {
    (settings as unknown as Record<string, unknown>)[key] = value;
    saveSettings();
  }
  function record(event: KeyboardEvent, key: keyof Settings) {
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      recording = null;
      return;
    }
    const chord = chordOf(event);
    if (chord) {
      set(key, chord);
      recording = null;
    }
  }
</script>

{#snippet row(key: string, help: string)}
  <span class="label">{label(key)} <HelpButton entry={helpFor([help])} /></span>
{/snippet}

<!-- Escape closes it even before anything inside has the focus. -->
<svelte:window onkeydown={(e) => e.key === 'Escape' && !recording && onclose()} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={onclose}>
  <div class="dialog" role="dialog" aria-modal="true" aria-label={t('settings.title')} tabindex="-1" onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{t('settings.title')}</h2>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="search" bind:value={query} placeholder={t('settings.search')} spellcheck="false" autofocus />
    </header>

    <div class="body">
      {#if visible('language') || visible('helpLevel')}
        <section>
          <h3>{t('settings.group.language')}</h3>
          {#if visible('language')}
            <div class="item">
              {@render row('language', 'help.settings.language')}
              <select value={locale.mode} onchange={(e) => setLangMode((e.currentTarget as HTMLSelectElement).value as LangMode)}>
                <option value="auto">{t('settings.opt.language.auto')}</option>
                <option value="en">English</option>
                <option value="de">Deutsch</option>
              </select>
              <HelpText entry={helpFor(['help.settings.language'])} />
            </div>
          {/if}
          {#if visible('helpLevel')}
            <div class="item">
              {@render row('helpLevel', 'help.settings.helpLevel')}
              <select value={help.level} onchange={(e) => setHelpLevel((e.currentTarget as HTMLSelectElement).value as HelpLevel)}>
                <option value="beginner">{t('help.level.beginner')}</option>
                <option value="compact">{t('help.level.compact')}</option>
              </select>
              <HelpText entry={helpFor(['help.settings.helpLevel'])} />
            </div>
          {/if}
        </section>
      {/if}

      {#each GROUPS as group (group.id)}
        {@const items = group.items.filter((i) => visible(i.key))}
        {#if items.length}
          <section>
            <h3>{t(`settings.group.${group.id}` as 'settings.group.ui')}</h3>
            {#each items as item (item.key)}
              {@const value = settings[item.key]}
              {@const helpKey = `help.settings.${item.key}`}
              <div class="item" class:changed={value !== DEFAULTS[item.key]}>
                {@render row(item.key, helpKey)}
                {#if item.kind === 'bool'}
                  <input type="checkbox" checked={value as boolean} onchange={(e) => set(item.key, (e.currentTarget as HTMLInputElement).checked)} />
                {:else if item.kind === 'number'}
                  <input type="number" min={item.min} max={item.max} step={item.step ?? 1} value={value as number} onchange={(e) => { const n = Number((e.currentTarget as HTMLInputElement).value); if (Number.isFinite(n)) set(item.key, Math.min(item.max, Math.max(item.min, n))); }} />
                {:else if item.kind === 'text'}
                  <input class="text" value={value as string} spellcheck="false" onchange={(e) => set(item.key, (e.currentTarget as HTMLInputElement).value.trim())} />
                {:else if item.kind === 'select'}
                  <select value={String(value)} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; set(item.key, typeof DEFAULTS[item.key] === 'number' ? Number(v) : v); }}>
                    {#each item.options as option (option)}<option value={option}>{optionLabel(item.key, option)}</option>{/each}
                  </select>
                {:else}
                  <span class="chord">
                    {#if recording === item.key}
                      <!-- svelte-ignore a11y_autofocus -->
                      <input class="recording" value={t('settings.pressKeys')} readonly autofocus onkeydown={(e) => record(e, item.key)} onblur={() => (recording = null)} />
                    {:else}
                      <kbd class:bad={!parseChord(value as string)}>{value}</kbd>
                      <button type="button" class="quiet small" onclick={() => (recording = item.key)}>{t('settings.change')}</button>
                      {#if value !== DEFAULTS[item.key]}<button type="button" class="quiet small" onclick={() => set(item.key, DEFAULTS[item.key])}>↺</button>{/if}
                    {/if}
                  </span>
                {/if}
                <HelpText entry={helpFor([helpKey])} />
              </div>
            {/each}
          </section>
        {/if}
      {/each}

      {#if visible('server')}
        <section>
          <h3>{t('settings.group.server')} <HelpButton entry={helpFor(['help.settings.server'])} /></h3>
          <HelpText entry={helpFor(['help.settings.server'])} />
          {#if server}
            <dl>
              <dt>{t('settings.server.history')}</dt>
              <dd>{t('settings.server.historyValue', { versions: String(server.historyKeepVersions), days: String(server.historyKeepDays) })}</dd>
              <dt>{t('settings.server.trash')}</dt>
              <dd>{server.trashKeepDays > 0 ? t('settings.server.trashDays', { days: String(server.trashKeepDays) }) : t('settings.server.never')}</dd>
              <dt>{t('settings.server.audit')}</dt>
              <dd>{server.auditMaxKb > 0 ? t('settings.server.auditSize', { kb: String(server.auditMaxKb) }) : t('settings.server.never')}</dd>
              <dt>{t('settings.server.port')}</dt>
              <dd>{server.webPort}</dd>
            </dl>
          {:else}
            <p class="muted">{t('settings.server.unavailable')}</p>
          {/if}
        </section>
      {/if}
    </div>

    <div class="buttons">
      <button type="button" class="quiet" onclick={resetSettings}>{t('settings.reset')}</button>
      <span class="grow"></span>
      <button type="button" onclick={onclose}>{t('settings.close')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(8, 6, 12, 0.62);
    display: grid;
    place-items: start center;
    padding-top: 5vh;
    z-index: 40;
  }
  .dialog {
    width: min(720px, calc(100vw - 24px));
    max-height: 88vh;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 14px;
    box-shadow:
      0 -3px 0 var(--brand-strong),
      var(--shadow-pop);
  }
  header {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  h2 {
    margin: 0;
    font-size: 15px;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 13px;
    color: var(--text-muted);
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .search {
    flex: 1;
  }
  .body {
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding-right: 4px;
  }
  .item {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 4px 12px;
    padding: 4px 0;
    border-bottom: 1px solid var(--line);
  }
  .item.changed .label::after {
    content: ' •';
    color: var(--brand);
  }
  .label {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  input,
  select {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 3px 6px;
  }
  input[type='number'] {
    width: 90px;
  }
  .text {
    width: 260px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .chord {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  kbd {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    padding: 2px 6px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
  }
  kbd.bad {
    border-color: var(--error);
  }
  .recording {
    width: 200px;
    border-color: var(--brand);
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px 16px;
    margin: 0;
    font-size: 13px;
  }
  dt {
    color: var(--text-muted);
  }
  dd {
    margin: 0;
  }
  .muted {
    color: var(--text-muted);
    font-size: 12px;
  }
  .small {
    padding: 2px 8px;
  }
  .buttons {
    display: flex;
    gap: 8px;
  }
  .grow {
    flex: 1;
  }
</style>
