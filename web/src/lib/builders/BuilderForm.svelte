<script lang="ts" module>
  import type { BuilderCall } from './model';

  /** What the form opens with. */
  export interface BuilderFormRequest {
    /** The object read from the script, or null for a new one. */
    call: BuilderCall | null;
    /** The registry of the event around the cursor (fixed), or null to choose one. */
    registry: string | null;
    receiver: string;
    indent: string;
    /** Whether the result needs a `StartupEvents.registry(...)` around it (no event at the cursor). */
    wrap: boolean;
    /** Shows the change before it is made; resolves false to go back to the form. */
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import FormShell from '../ui/FormShell.svelte';
  import { formMode } from '../nav/formMode.svelte';
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import ValueField from '../recipes/ValueField.svelte';
  import { emptyValue, type Value, type Widget } from '../recipes/model';
  import { builderType, type BuilderCatalog } from './catalog';
  import { helpFor, labelFor } from '../help.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import FieldName from '../help/FieldName.svelte';
  import { COMMON, emptyFieldValue, isTouched, registryId, writeBuilder, type Field, type FieldValue } from './model';
  import { readAsset } from '../api';
  import TextureEditor, { type TextureRequest } from '../texture/TextureEditor.svelte';
  import { defaultTexture, texturePath } from '../texture/pixels';

  /** An id with its picture and search button needs more room than a number beside it. */
  const isId = (widget: Widget) => widget.kind === 'item' || widget.kind === 'ingredient';

  interface Props {
    request: BuilderFormRequest;
    catalog: BuilderCatalog;
    pick: (kind: PickKind) => Promise<Pick | null>;
  }

  let { request, catalog, pick }: Props = $props();

  // Mounted fresh per request: the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = request.call;
  // svelte-ignore state_referenced_locally
  const editing = start !== null;
  // svelte-ignore state_referenced_locally
  let registry = $state(start?.registry ?? request.registry ?? 'item');
  let type = $state(start?.type ?? '');
  let id = $state(start?.id ?? '');
  let values = $state<Record<string, FieldValue>>(start ? structuredClone($state.snapshot(start.values) as Record<string, FieldValue>) : {});
  const extra = start?.extra ?? [];
  let fields = $state<Field[]>([]);
  let moreOpen = $state(false);
  let filter = $state('');
  let idInput: HTMLInputElement | undefined = $state();

  const entry = $derived(catalog.registries.find((r) => r.registry === registryId(registry)));
  /** Registries as the event names them: `item` for minecraft:item. */
  const registryName = (full: string) => (full.startsWith('minecraft:') ? full.slice(10) : full);
  const typeName = (full: string) => (full.startsWith('kubejs:') ? full.slice(7) : full);

  // Fields follow the chosen registry and type; what was filled in stays where the name matches.
  $effect(() => {
    const r = registryId(registry);
    const tp = type;
    catalog.fields(r, tp).then((list) => {
      if (registryId(registry) !== r || type !== tp) return;
      for (const field of list) if (!values[field.name] || values[field.name].kind !== emptyFieldValue(field).kind) values[field.name] = emptyFieldValue(field);
      fields = list;
    });
  });
  // The id field gets the cursor once, when it first shows; not again when the form redraws it
  // (a row added further down would lose the cursor to it).
  let idFocused = false;
  $effect(() => {
    if (!idInput || idFocused) return;
    idFocused = true;
    idInput.focus();
  });

  const common = $derived.by(() => {
    const names = COMMON[registryId(registry)] ?? [];
    return names.map((name) => fields.find((f) => f.name === name)).filter((f): f is Field => !!f);
  });
  const rest = $derived(fields.filter((f) => !common.includes(f)));
  const restShown = $derived.by(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    // Fields with a value always show, so nothing set is hidden.
    // The readable name counts too, so "Härte" finds `hardness`.
    const text = (f: Field) => `${f.name} ${labelFor([`label.prop.${f.name}`]) ?? ''}`.toLowerCase();
    return rest.filter((f) => words.every((w) => text(f).includes(w)) || isSetValue(values[f.name]));
  });
  const isSetValue = isTouched;
  /** Groups (food, fluid type) the user opened; a group with values is always open. */
  let openGroups = $state<Record<string, boolean>>({});

  const written = $derived.by(() => {
    const call: BuilderCall = { registry, receiver: start?.receiver ?? request.receiver, id, type, values, extra };
    const { code, missing } = writeBuilder(call, fields, request.wrap ? '  ' : request.indent);
    if (!request.wrap) return { code, missing };
    return { code: `StartupEvents.registry(${quoteJs(registry)}, ${call.receiver} => {\n  ${code}\n})`, missing };
  });
  const quoteJs = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

  const choiceLabel = (option: string) => option.replace(/SoundType$/, '') || option;

  let applying = $state(false);
  async function apply() {
    if (written.missing || applying) return;
    const code = written.code;
    applying = true;
    try {
      if (request.confirm && !(await request.confirm(code))) return;
    } finally {
      applying = false;
    }
    request.resolve(code);
  }
  const cancel = () => request.resolve(null);

  /** `item` for minecraft:item, as the help keys name registries. */
  const shortRegistry = $derived(registryName(registryId(registry)).replace(/^.*:/, ''));
  const fieldHelp = (f: Field) => helpFor([`help.builder.${shortRegistry}.${f.name}`, `help.prop.${f.name}`], f.info, `prop.${f.name}`);
  const typeHelp = $derived(type ? helpFor([`help.builder.type.${shortRegistry}.${typeName(type)}`]) : null);

  // ---- texture: items and blocks get a picture to paint or upload
  const textureKind = $derived(shortRegistry === 'item' ? 'item' : shortRegistry === 'block' ? 'block' : null);
  /** The text of a one-argument field such as `texture('kubejs:item/ruby')`. */
  function textOf(value: FieldValue | undefined): string {
    if (value?.kind !== 'args') return '';
    const first = value.values[0];
    return first && (first.kind === 'text' || first.kind === 'ingredient') ? ('value' in first ? first.value : first.id).trim() : '';
  }
  const textureId = $derived.by(() => {
    if (!textureKind) return null;
    const own = textOf(values[textureKind === 'item' ? 'texture' : 'textureAll']);
    return own || defaultTexture(textureKind, id);
  });
  const textureFile = $derived(textureId ? texturePath(textureId) : null);
  let textureUrl = $state<string | null>(null);
  let textureRequest = $state<TextureRequest | null>(null);
  let textureStamp = $state(0);
  $effect(() => {
    const file = textureFile;
    void textureStamp;
    let url: string | null = null;
    let live = true;
    textureUrl = null;
    if (!file) return;
    // A short wait so typing an id does not fetch on every key.
    const timer = setTimeout(() => {
      readAsset(file)
        .then((blob) => {
          if (!live || !blob) return;
          url = URL.createObjectURL(blob);
          textureUrl = url;
        })
        .catch(() => {});
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  });
  function paintTexture() {
    if (!textureFile) return;
    textureRequest = {
      path: textureFile,
      resolve: (saved) => {
        textureRequest = null;
        if (saved) textureStamp++;
      },
    };
  }
</script>

{#snippet field(f: Field, values: Record<string, FieldValue>)}
  {@const help = fieldHelp(f)}
  {#if f.kind === 'sub' && values[f.name]?.kind === 'sub'}
    {@const v = values[f.name] as { kind: 'sub'; values: Record<string, FieldValue>; extra: string[] }}
    {@const open = openGroups[f.name] || isTouched(v)}
    <div class="group">
      <button type="button" class="quiet group-head" onclick={() => (openGroups[f.name] = !open)} aria-expanded={open}>
        {open ? '▾' : '▸'} <FieldName friendly={labelFor([`label.prop.${f.name}`])} code={`${f.name}(${f.param} => …)`} />
      </button>
      <HelpButton entry={help} />
      <HelpText entry={help} />
      {#if open}
        <div class="group-fields">
          {#each f.fields as inner (inner.name)}{@render field(inner, v.values)}{/each}
          {#if v.extra.length}
            <div class="field">
              <span class="label">{t('recipe.form.extra')}</span>
              <code class="extra">{v.extra.join(' ')}</code>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {:else}
  <div class="field">
    <span class="label"><FieldName friendly={labelFor([`label.prop.${f.name}`])} code={f.kind === 'choice' ? '…SoundType()' : f.name} /> <HelpButton entry={help} /></span>
    {#if f.kind === 'flag' && values[f.name]?.kind === 'flag'}
      {@const v = values[f.name] as { kind: 'flag'; state: '' | 'on' | 'off' }}
      {#if f.withBoolean}
        <select bind:value={v.state}>
          <option value="">{t('recipe.form.unset')}</option>
          <option value="on">{t('recipe.form.yes')}</option>
          <option value="off">{t('recipe.form.no')}</option>
        </select>
      {:else}
        <input type="checkbox" checked={v.state === 'on'} onchange={(e) => (v.state = (e.currentTarget as HTMLInputElement).checked ? 'on' : '')} />
      {/if}
    {:else if f.kind === 'choice' && values[f.name]?.kind === 'choice'}
      {@const v = values[f.name] as { kind: 'choice'; option: string }}
      <select bind:value={v.option}>
        <option value="">{t('recipe.form.unset')}</option>
        {#each f.options as option (option)}<option value={option}>{choiceLabel(option)}</option>{/each}
      </select>
    {:else if f.kind === 'map' && values[f.name]?.kind === 'map'}
      {@const v = values[f.name] as { kind: 'map'; values: Record<string, Value> }}
      <span class="params">
        {#each f.keys as key (key)}
          <span class="param">
            <ValueField widget={f.widget} bind:value={v.values[key]} {pick} enums={catalog.enums} />
            <span class="param-name">{labelFor([`label.key.${key}`]) ?? key}</span>
          </span>
        {/each}
      </span>
    {:else if f.kind === 'args' && values[f.name]?.kind === 'rows'}
      {@const v = values[f.name] as { kind: 'rows'; rows: Value[][] }}
      <span class="rows">
        {#each v.rows as row, r (r)}
          <span class="params">
            {#each f.params as param, i (i)}
              <span class="param" class:id={isId(param.widget)} title={param.name}>
                <ValueField widget={param.widget} bind:value={row[i]} {pick} enums={catalog.enums} />
                {#if param.name}<span class="param-name">{labelFor([`label.param.${f.name}.${param.name}`, `label.param.${param.name}`]) ?? param.name}</span>{/if}
              </span>
            {/each}
            <button type="button" class="quiet small" onclick={() => v.rows.splice(r, 1)} aria-label={t('recipe.form.remove')}>×</button>
          </span>
        {/each}
        <button type="button" class="quiet small add" onclick={() => v.rows.push(f.params.map((p) => emptyValue(p.widget)))}>+ {t('recipe.form.add')}</button>
      </span>
    {:else if f.kind === 'args' && values[f.name]?.kind === 'args'}
      {@const v = values[f.name] as { kind: 'args'; values: Value[] }}
      <span class="params">
        {#each f.params as param, i (i)}
          <span class="param" class:id={isId(param.widget)} title={param.name}>
            <ValueField widget={param.widget} bind:value={v.values[i]} {pick} enums={catalog.enums} />
            {#if f.params.length > 1 && param.name}<span class="param-name">{labelFor([`label.param.${f.name}.${param.name}`, `label.param.${param.name}`]) ?? param.name}</span>{/if}
          </span>
        {/each}
      </span>
    {/if}
    <HelpText entry={help} />
  </div>
  {/if}
{/snippet}

<FormShell mode={formMode.current} icon="minecraft:emerald" title={editing ? t('builder.form.edit') : request.registry === 'item' ? t('start.task.item') : request.registry === 'block' ? t('start.task.block') : request.registry === 'mob_effect' ? t('start.task.effect') : request.registry === 'potion' ? t('start.task.potion') : t('builder.form.title')} onclose={cancel}>
    <div class="form-tools">
        <HelpToggle />
    </div>
    <div class="head">
      <label>
        <span class="head-label">{t('builder.form.registry')} <HelpButton entry={helpFor(['help.builder.registry'])} /></span>
        {#if editing || request.registry !== null}
          <span class="fixed" title={t('builder.form.registryFixed')} aria-label={`${registry} – ${t('builder.form.registryFixedShort')}`}>
            {registry}
            <svg class="lock" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="8" fill="currentColor" /><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2" /></svg>
          </span>
        {:else}
          <select bind:value={registry}>
            {#each catalog.registries as r (r.registry)}<option value={registryName(r.registry)}>{registryName(r.registry)}</option>{/each}
            {#if !catalog.registries.some((r) => registryName(r.registry) === registry)}<option value={registry}>{registry}</option>{/if}
          </select>
        {/if}
      </label>
      <label>
        <span class="head-label">{t('builder.form.type')} <HelpButton entry={helpFor(['help.builder.type'])} /></span>
        <select bind:value={type}>
          <option value="">{entry?.defaultType && typeName(entry.defaultType) !== 'default' ? `${typeName(entry.defaultType)} (${t('builder.form.default')})` : t('builder.form.default')}</option>
          {#each entry?.types.filter((tp) => tp.type !== entry.defaultType) ?? [] as tp (tp.type)}<option value={typeName(tp.type)}>{typeName(tp.type)}</option>{/each}
          {#if type && entry && !builderType(entry, type)}<option value={type}>{type}</option>{/if}
        </select>
      </label>
      <label class="grow">
        <span class="head-label">{t('builder.form.id')} <HelpButton entry={helpFor(['help.builder.id'])} /></span>
        <input bind:this={idInput} bind:value={id} placeholder={t('builder.form.idHint', { kind: registryName(registry).split(/[:/]/).pop() ?? 'item' })} spellcheck="false" />
      </label>
    </div>
    <div class="head-help">
      <HelpText entry={helpFor(['help.builder.registry'])} />
      <HelpText entry={helpFor(['help.builder.type'])} />
      <HelpText entry={typeHelp} />
      <HelpText entry={helpFor(['help.builder.id'])} />
    </div>

    {#if textureKind}
      <div class="texture">
        <span class="thumb">
          {#if textureUrl}<img src={textureUrl} alt="" width="32" height="32" />{:else}<span class="none">?</span>{/if}
        </span>
        <span class="texture-text">
          <span class="head-label">{t('texture.field')} <HelpButton entry={helpFor(['help.texture.field'])} /></span>
          {#if textureFile}
            <code title={textureFile}>{textureFile}</code>
            {#if !textureUrl}<span class="muted small-text" title={t('texture.missing')}>{t('texture.missing')}</span>{/if}
          {:else}
            <span class="muted small-text" title={t('texture.needId')}>{t('texture.needId')}</span>
          {/if}
        </span>
        <button type="button" class="quiet" onclick={paintTexture} disabled={!textureFile}>{textureUrl ? t('texture.edit') : t('texture.create')}</button>
      </div>
      <HelpText entry={helpFor(['help.texture.field'])} />
    {/if}

    <div class="fields">
      {#if fields.length === 0}
        <p class="muted">{entry ? t('blocks.loading') : t('builder.form.unknownRegistry')}</p>
      {/if}
      {#each common as f (f.name)}{@render field(f, values)}{/each}
      {#if rest.length}
        <button type="button" class="quiet more" onclick={() => (moreOpen = !moreOpen)} aria-expanded={moreOpen}>
          {moreOpen ? '▾' : '▸'} {t('builder.form.more', { count: String(rest.length) })}
        </button>
        <HelpText entry={helpFor(['help.builder.more'])} />
        {#if moreOpen}
          <input class="filter" bind:value={filter} placeholder={t('builder.form.filter')} spellcheck="false" />
        {/if}
        {#each moreOpen ? restShown : rest.filter((f) => isSetValue(values[f.name])) as f (f.name)}{@render field(f, values)}{/each}
      {/if}
      {#if extra.length}
        <div class="field">
          <span class="label">{t('recipe.form.extra')}</span>
          <code class="extra">{extra.join(' ')}</code>
        </div>
      {/if}
    </div>

    <pre class="preview">{written.code}</pre>
    <EffectNote effect="restart" />
    {#if written.missing}<p class="warn">{t('builder.form.missingId')}</p>{/if}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={written.missing || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

{#if textureRequest}<TextureEditor request={textureRequest} {pick} />{/if}

<style>
  .texture {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 14px;
    margin-bottom: 8px;
    background: var(--surface);
    border-radius: var(--radius);
  }
  .thumb {
    width: 48px;
    height: 48px;
    display: grid;
    place-items: center;
    flex: none;
    background: repeating-conic-gradient(#3a3a3a 0% 25%, #2a2a2a 0% 50%) 0 0 / 8px 8px;
    border-radius: var(--radius);
  }
  .thumb img {
    image-rendering: pixelated;
  }
  .none {
    color: var(--text-muted);
  }
  .texture-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
    font-size: 14px;
    color: var(--text-muted);
  }
  /* Three lines are kept free and each line stays on one line, so typing the id (the path grows,
     the "no picture yet" line comes and goes) never pushes the fields below up and down. */
  .texture-text {
    min-height: calc(3 * 1.55em + 4px);
    justify-content: center;
  }
  .texture-text > code,
  .texture-text > .small-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .texture-text code {
    color: var(--text);
  }
  .small-text {
    font-size: 13px;
  }
  .group {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 8px 6px;
  }
  .group-head {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    padding: 2px 4px;
    text-align: left;
  }
  .group-fields {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 6px;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .rows .add {
    align-self: flex-start;
  }
  .param-name {
    display: block;
    font-size: 12px;
    color: var(--text-muted);
    padding-left: 2px;
  }
  .head {
    display: grid;
    grid-template-columns: minmax(150px, 210px) minmax(160px, 220px) minmax(0, 1fr);
    gap: 16px 20px;
    margin: 4px 0 12px;
  }
  .head label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    color: var(--text);
    font-size: 14px;
    font-weight: 600;
  }
  .head select,
  .head input {
    width: 100%;
    font-weight: 400;
  }
  /* A registry the task set: shown as a sign, not as a dropdown that does nothing. */
  .fixed {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 34px;
    padding: 0 12px;
    background: var(--brand-tint);
    color: var(--text);
    font: 500 14px var(--font-mono);
    border-left: 3px solid var(--brand);
    border-radius: var(--radius);
  }
  .fixed {
    justify-content: space-between;
    cursor: help;
  }
  .lock {
    color: var(--text-faint);
  }
  @media (max-width: 800px) {
    .head {
      grid-template-columns: 1fr 1fr;
    }
    .head .grow {
      grid-column: 1 / -1;
    }
  }
  .grow input,
  .filter {
    font-family: var(--font-mono);
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow: auto;
    /* Room for the focus ring, without moving the right edge. */
    padding-right: 4px;
    margin-right: -4px;
  }
  .field > select {
    max-width: none;
  }
  .head-label {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .head-help {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .head-help:empty {
    display: none;
  }
  .params {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    min-width: 0;
  }
  .param {
    display: flex;
    flex-direction: column;
    flex: 1 1 90px;
    min-width: 0;
  }
  /* An id with its picture and search button needs room to be read; the rest wraps below it. */
  .param.id {
    flex: 2.5 1 220px;
  }
  .more {
    align-self: flex-start;
    padding: 2px 8px;
  }
  @media (max-width: 640px) {
    .texture {
      flex-wrap: wrap;
    }
    .texture-text {
      flex-basis: 150px;
    }
    .texture-text > .small-text {
      white-space: normal;
    }
  }
</style>
