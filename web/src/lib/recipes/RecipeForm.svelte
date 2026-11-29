<script lang="ts" module>
  import type { RecipeCall } from './model';

  /** What the form opens with: a recipe read from the script, or nothing for a new one. */
  export interface RecipeFormRequest {
    call: RecipeCall | null;
    /** The event variable for a new recipe. */
    receiver: string;
    /** Indentation of the line the code goes on, for chained calls on lines of their own. */
    indent: string;
    /** Shows the change before it is made; resolves false to go back to the form. */
    confirm?: (code: string) => Promise<boolean>;
    resolve: (code: string | null) => void;
  }
</script>

<script lang="ts">
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import type { RecipeType } from '../wiki/data';
  import { COMMON_TYPES, TYPE_ALIASES, type RecipeCatalog } from './catalog';
  import ValueField from './ValueField.svelte';
  import { help, helpFor, labelFor } from '../help.svelte';
  import { settings } from '../settings.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import FieldName from '../help/FieldName.svelte';
  import { emptyValue, gridFrom, gridToValues, hasGrid, newCall, writeCall, type Grid } from './model';
  import { customCall } from './fromJson';
  import { getRecipeJson } from '../api';
  import { loadRecipeIds } from '../wiki/data';

  interface Props {
    request: RecipeFormRequest;
    catalog: RecipeCatalog;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
  }

  let { request, catalog, pick }: Props = $props();

  // The form is mounted fresh per request, so the start values are read once on purpose.
  // svelte-ignore state_referenced_locally
  let call = $state<RecipeCall | null>(request.call ? structuredClone($state.snapshot(request.call) as RecipeCall) : null);
  // svelte-ignore state_referenced_locally
  const editing = request.call !== null;
  let filter = $state('');
  /** Also list the other spellings of a type (folded by default); a search always finds them. */
  let showAliases = $state(false);
  /** Also list types the form has no fields for (folded by default); a search always finds them. */
  let showNoFields = $state(false);
  let filterInput: HTMLInputElement | undefined = $state();
  let dialog: HTMLDivElement | undefined = $state();
  // Take the focus from the code editor, so typing goes into the form.
  $effect(() => {
    if (filterInput) filterInput.focus();
    else dialog?.focus();
  });

  /** The grid of a shaped recipe, or null to show pattern and key as plain fields. */
  let grid = $state<Grid | null>(null);
  function setUpGrid() {
    grid = call && hasGrid(call.type) ? gridFrom(call.values.pattern, call.values.key) : null;
  }
  setUpGrid();

  const rank = (id: string) => (COMMON_TYPES.includes(id) ? COMMON_TYPES.indexOf(id) : COMMON_TYPES.length);
  /** Common types first, the rest by mod and name. */
  const ordered = $derived([...catalog.types].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id)));
  const aliasCount = $derived(catalog.types.filter((type) => TYPE_ALIASES[type.id] && catalog.types.some((t) => t.id === TYPE_ALIASES[type.id])).length);
  /**
   * A type whose schema names no fields (a mod registered the recipe type, but no script schema
   * describes it): the form can only take its JSON.
   */
  const noFields = (type: RecipeType) => type.keys.every((k) => k.excluded);
  const noFieldsCount = $derived(catalog.types.filter(noFields).length);
  const visible = $derived.by(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
    return ordered.filter((type) => {
      // An alias whose main type exists stays folded unless asked for or searched.
      const folded = TYPE_ALIASES[type.id] && catalog.types.some((t) => t.id === TYPE_ALIASES[type.id]);
      if (folded && !showAliases && words.length === 0) return false;
      if (noFields(type) && !showNoFields && words.length === 0) return false;
      // The description counts too, so "furnace" or "Werkbank" finds the right types.
      const text = `${type.id} ${helpFor(typeHelpKeys(type.id))?.text ?? ''}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  });

  function chooseType(type: RecipeType) {
    const before = call;
    const next = newCall(type, before?.receiver ?? request.receiver, catalog.keyWidget);
    // Keep what was filled in for keys of the same name.
    if (before) {
      for (const key of type.keys) {
        const name = key.names[0];
        const old = before.values[name];
        if (old && old.kind === emptyValue(catalog.keyWidget(key)).kind) next.values[name] = old;
      }
      next.id = before.id;
    }
    call = next;
    setUpGrid();
    if (noFields(type)) void loadExample(type.id);
  }

  // ---- types without fields: the recipe as JSON, written as `event.custom(...)`
  let customJson = $state('');
  /** Starts from a recipe of this type the game already has, else from just its type. */
  async function loadExample(typeId: string) {
    customJson = JSON.stringify({ type: typeId }, null, 2);
    try {
      const example = (await loadRecipeIds()).find((r) => r.serializer === typeId || r.type === typeId);
      if (example && call?.type.id === typeId) customJson = JSON.stringify(JSON.parse(await getRecipeJson(example.id)), null, 2);
    } catch {
      // No example: the bare type stays.
    }
  }
  const customParsed = $derived.by(() => {
    try {
      const v = JSON.parse(customJson);
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  });

  /** The call with the grid written into pattern and key. */
  /** With a namespace in the settings, a recipe without an id gets `<namespace>:<result>`. */
  const autoId = $derived.by(() => {
    const ns = settings.recipeNamespace.trim();
    if (!call || !ns) return '';
    const result = Object.values(call.values).find((v) => v.kind === 'item' && v.id.trim());
    return result && result.kind === 'item' ? `${ns}:${result.id.trim().replace(/^.*:/, '').replace(/[^a-z0-9_/.-]/g, '_')}` : '';
  });
  const effective = $derived.by(() => {
    if (!call) return null;
    const id = call.id || autoId;
    if (!grid) return { ...call, id };
    const { pattern, key } = gridToValues(grid);
    return { ...call, id, values: { ...call.values, pattern, key } };
  });
  const written = $derived.by(() => {
    if (!effective) return null;
    if (!noFields(effective.type)) return writeCall(effective, request.indent);
    // Without fields the JSON is the recipe; a broken one counts as missing.
    return customParsed
      ? { code: customCall(customParsed, effective.receiver, effective.id, request.indent), missing: [], dropped: [] }
      : { code: '', missing: ['json'], dropped: [] };
  });
  const keys = $derived(call ? call.type.keys.filter((k) => !k.excluded && !(grid && (k.names[0] === 'pattern' || k.names[0] === 'key'))) : []);

  async function pickCell(i: number) {
    const chosen = await pick('item');
    if (chosen && grid) grid.cells[i] = chosen.prefix + chosen.id;
  }
  function resize(size: number) {
    if (!grid) return;
    const cells = new Array<string>(size * size).fill('');
    for (let r = 0; r < Math.min(size, grid.size); r++) for (let c = 0; c < Math.min(size, grid.size); c++) cells[r * size + c] = grid.cells[r * grid.size + c];
    grid = { size, cells };
  }
  const cellIcon = (id: string) => (id && !/^[#@]/.test(id) ? itemIcon(id) : null);

  let applying = $state(false);
  async function apply() {
    if (!written || written.missing.length > 0 || applying) return;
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

  /** The type's own help, or the one shared by the special recipes. */
  const typeHelpKeys = (id: string) => [`help.recipe.type.${id}`, /:crafting_special_|:special$/.test(id) ? 'help.recipe.type.special' : null];
  /** A key as the messages name it: its readable name where there is one. */
  const keyName = (name: string) => labelFor([`label.recipe.key.${name}`]) ?? name;

  /** Input/output badges only on things that go in or come out; KubeJS also marks times and xp. */
  function showsRole(key: RecipeType['keys'][number]) {
    const widget = catalog.keyWidget(key);
    const kind = widget.kind === 'list' || widget.kind === 'pattern' ? widget.of.kind : widget.kind;
    return kind === 'item' || kind === 'ingredient';
  }
  /** Help for a key: by its name first, else by what kind of value it holds. */
  function keyHelp(key: RecipeType['keys'][number]) {
    const widget = catalog.keyWidget(key);
    const kind = key.component === 'ticks' ? 'ticks' : widget.kind === 'ingredient' && widget.pick === 'fluid' ? 'fluid' : widget.kind === 'list' ? widget.of.kind : widget.kind;
    return helpFor([`help.recipe.key.${key.names[0]}`, `help.recipe.widget.${kind}`], undefined, `recipe.key.${key.names[0]}`);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(e) => e.key === 'Escape' && cancel()}>
  <div class="recipe-form" bind:this={dialog} role="dialog" aria-modal="true" aria-label={t('recipe.form.title')} tabindex="-1" onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{editing ? t('recipe.form.edit') : t('recipe.form.title')}</h2>
      {#if call}
        <code class="type">{call.type.id}</code>
        <button type="button" class="quiet small" onclick={() => (call = null)}>{t('recipe.form.changeType')}</button>
      {/if}
      <HelpToggle />
    </header>
    {#if call}
      <HelpText entry={helpFor(typeHelpKeys(call.type.id))} />
    {:else}
      <HelpText entry={helpFor(['help.recipe.types'])} />
    {/if}

    {#if !call}
      <input class="filter" bind:this={filterInput} bind:value={filter} placeholder={t('recipe.form.searchType')} spellcheck="false" />
      <ul class="types">
        {#each visible as type (type.id)}
          {@const typeHelp = helpFor(typeHelpKeys(type.id))}
          <li>
            <button type="button" class="type-row" onclick={() => chooseType(type)} title={typeHelp?.text}>
              <code>{type.id}</code>
              {#if TYPE_ALIASES[type.id]}<span class="alias">{t('recipe.form.aliasOf', { type: TYPE_ALIASES[type.id] })}</span>{/if}
              {#if noFields(type)}<span class="alias">{t('recipe.form.jsonOnly')}</span>{/if}
              <span class="muted">{help.level === 'beginner' && typeHelp ? typeHelp.text : type.keys.filter((k) => !k.excluded && !k.optional).map((k) => k.names[0]).join(', ')}</span>
            </button>
          </li>
        {/each}
      </ul>
      {#if noFieldsCount && !filter.trim()}
        <button type="button" class="quiet small aliases" onclick={() => (showNoFields = !showNoFields)} aria-expanded={showNoFields}>
          {showNoFields ? '▾' : '▸'} {t('recipe.form.noFields', { count: String(noFieldsCount) })}
        </button>
      {/if}
      {#if aliasCount && !filter.trim()}
        <button type="button" class="quiet small aliases" onclick={() => (showAliases = !showAliases)} aria-expanded={showAliases}>
          {showAliases ? '▾' : '▸'} {t('recipe.form.aliases', { count: String(aliasCount) })}
        </button>
      {/if}
    {:else}
      <div class="fields">
        {#if noFields(call.type)}
          <div class="field">
            <span class="label">{t('recipe.form.json')} <HelpButton entry={helpFor(['help.recipe.json'])} /></span>
            <textarea class="json" bind:value={customJson} spellcheck="false" rows="12"></textarea>
            <HelpText entry={helpFor(['help.recipe.json'])} />
            {#if !customParsed}<span class="warn">{t('recipe.form.jsonBroken')}</span>{/if}
          </div>
        {/if}
        {#if grid}
          <div class="field">
            <span class="label">
              {t('recipe.form.grid')}
              <HelpButton entry={helpFor(['help.recipe.grid'])} />
              <select value={grid.size} onchange={(e) => resize(Number((e.currentTarget as HTMLSelectElement).value))} aria-label={t('recipe.form.gridSize')}>
                {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as n (n)}<option value={n}>{n}×{n}</option>{/each}
              </select>
            </span>
            <div class="grid" style:grid-template-columns={`repeat(${grid.size}, 40px)`}>
              {#each grid.cells as id, i (i)}
                {@const icon = cellIcon(id)}
                <button
                  type="button"
                  class="cell"
                  title={id || t('recipe.form.emptyCell')}
                  onclick={() => pickCell(i)}
                  oncontextmenu={(e) => {
                    e.preventDefault();
                    if (grid) grid.cells[i] = '';
                  }}
                >
                  {#if icon}<img src={icon} alt={id} />{:else if id}<span class="tag">{id.replace(/^.*[:/]/, '')}</span>{/if}
                </button>
              {/each}
            </div>
            <span class="hint">{t('recipe.form.gridHint')}</span>
            <HelpText entry={helpFor(['help.recipe.grid'])} />
          </div>
        {/if}
        {#each keys as key (key.names[0])}
          {@const name = key.names[0]}
          {@const help = keyHelp(key)}
          <div class="field">
            <span class="label">
              <FieldName friendly={labelFor([`label.recipe.key.${name}`])} code={name} />
              {#if showsRole(key) && !labelFor([`label.recipe.key.${name}`])}<span class="role {key.role}">{t(`recipe.form.role.${key.role}` as const)}</span>{/if}
              {#if key.optional}<span class="muted">{t('recipe.form.optional')}{key.defaultValue ? ` (${key.defaultValue})` : ''}</span>{/if}
              <HelpButton entry={help} />
            </span>
            <ValueField widget={catalog.keyWidget(key)} bind:value={call.values[name]} {pick} enums={catalog.enums} />
            <HelpText entry={help} />
          </div>
        {/each}
        <div class="field">
          <span class="label">{t('recipe.form.id')} <span class="muted">{t('recipe.form.optional')}</span> <HelpButton entry={helpFor(['help.recipe.id'])} /></span>
          <input class="id-input" bind:value={call.id} placeholder={autoId || t('recipe.form.idHint')} spellcheck="false" />
          <HelpText entry={helpFor(['help.recipe.id'])} />
        </div>
        {#if call.extra.length}
          <div class="field">
            <span class="label">{t('recipe.form.extra')}</span>
            <code class="extra">{call.extra.join('')}</code>
          </div>
        {/if}
      </div>

      {#if written}
        <pre class="preview">{written.code}</pre>
        {#if written.missing.length}<p class="warn">{t('recipe.form.missing', { keys: written.missing.map(keyName).join(', ') })}</p>{/if}
        {#if written.dropped.length}<p class="warn">{t('recipe.form.dropped', { keys: written.dropped.map(keyName).join(', ') })}</p>{/if}
      {/if}
    {/if}

    {#if call}<EffectNote effect="reload" />{/if}
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={apply} disabled={!written || written.missing.length > 0 || applying}>{editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: start center;
    padding-top: 6vh;
    z-index: 25;
  }
  .recipe-form {
    width: min(680px, calc(100vw - 32px));
    max-height: 86vh;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 16px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .type {
    color: var(--accent);
  }
  .filter,
  .id-input {
    font: inherit;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 6px 8px;
  }
  .alias {
    font-size: 11px;
    color: var(--muted);
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: 8px;
    white-space: nowrap;
  }
  .json {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 6px;
    resize: vertical;
    min-width: 0;
  }
  .aliases {
    align-self: flex-start;
    padding: 2px 8px;
  }
  .types {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: auto;
    min-height: 120px;
  }
  .type-row {
    display: flex;
    gap: 10px;
    align-items: baseline;
    width: 100%;
    text-align: left;
    background: none;
    border-radius: 3px;
    padding: 4px 6px;
  }
  .type-row:hover {
    background: var(--hover);
  }
  .muted {
    color: var(--muted);
    font-size: 12px;
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow: auto;
    padding-right: 4px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .label {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
  }
  .label select {
    font: inherit;
    font-weight: normal;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
  }
  .role {
    font-size: 11px;
    font-weight: normal;
    padding: 0 6px;
    border-radius: 8px;
    background: var(--selected);
    color: var(--muted);
  }
  .role.input {
    color: #9cdcfe;
  }
  .role.output {
    color: #b5cea8;
  }
  .grid {
    display: grid;
    gap: 4px;
  }
  .cell {
    width: 40px;
    height: 40px;
    padding: 0;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 3px;
    display: grid;
    place-items: center;
    overflow: hidden;
  }
  .cell:hover {
    border-color: var(--accent);
    background: var(--hover);
  }
  .cell img {
    width: 32px;
    height: 32px;
    image-rendering: pixelated;
  }
  .tag {
    font-size: 9px;
    line-height: 1.1;
    word-break: break-all;
    color: var(--text);
  }
  .hint {
    color: var(--muted);
    font-size: 12px;
  }
  .extra {
    color: var(--muted);
  }
  .preview {
    margin: 0;
    padding: 8px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 4px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
    max-height: 120px;
    overflow: auto;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 12px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .small {
    padding: 2px 8px;
  }
</style>
