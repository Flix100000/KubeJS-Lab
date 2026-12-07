<script lang="ts" module>
  import { untrack } from 'svelte';
  import type { RecipeCall, Value } from './model';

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
  import { SvelteSet } from 'svelte/reactivity';
  import Loading from '../ui/Loading.svelte';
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
  import { loadRecipeIds, loadRegistry } from '../wiki/data';
  import FormShell from '../ui/FormShell.svelte';
  import { formMode } from '../nav/formMode.svelte';
  import GuessField from './GuessField.svelte';
  import { recipeTypeIcon, recipeTypeName, workstationFace } from './typeNames';
  import { stationFor } from './stations';
  import StationSlot from './StationSlot.svelte';
  import ItemStackEditor from './ItemStackEditor.svelte';
  import { textureUrl } from '../icons';
  import Icon from '../ui/Icon.svelte';
  import { emptyFor, emptyIds, fieldsFor, guessFields, missingField, resultIdOf, type Field } from './guess';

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
      const text = `${type.id} ${recipeTypeName(type.id)} ${helpFor(typeHelpKeys(type.id))?.text ?? ''}`.toLowerCase();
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
  // The form's fields are guessed from recipes of the type the game has (see guess.ts); the
  // JSON text is the way out for anything the guess does not cover.
  /** How many of the game's recipes the guess looks at. */
  const SAMPLES = 24;
  let customJson = $state('');
  /** The recipe JSON the guessed form edits. */
  let customValue = $state<Record<string, unknown>>({});
  let guessed = $state<Field[]>([]);
  /** Whether the guess is still loading. */
  let guessing = $state(false);
  /** Edit the JSON text instead of the guessed fields. */
  let asJson = $state(false);
  /**
   * Guesses the fields from recipes of this type the game already has, and starts from the first
   * of them (or from `start`, a recipe the script already has), else from just its type.
   */
  async function loadExample(typeId: string, start?: Record<string, unknown>) {
    customValue = start ?? { type: typeId };
    guessed = [];
    asJson = false;
    guessing = true;
    try {
      const examples = (await loadRecipeIds()).filter((r) => r.serializer === typeId || r.type === typeId).slice(0, SAMPLES);
      const recipes = (await Promise.all(examples.map((r) => getRecipeJson(r.id).then((text) => JSON.parse(text), () => null)))).filter(Boolean);
      if (call?.type.id !== typeId) return;
      guessed = guessFields(recipes);
      // The type first, so the written recipe says what it is at the top.
      if (!start && recipes.length) customValue = { type: typeId, ...recipes[0] };
    } catch {
      // No examples: the bare type stays, edited as JSON.
    } finally {
      guessing = false;
      if (!guessed.length) asJson = true;
      customJson = JSON.stringify($state.snapshot(customValue), null, 2);
    }
  }
  /** Switches between the fields and the JSON text, carrying the recipe over. */
  function toggleJson() {
    if (asJson) {
      if (!customParsed) return;
      customValue = customParsed;
    } else {
      customJson = JSON.stringify($state.snapshot(customValue), null, 2);
    }
    asJson = !asJson;
  }
  const customFields = $derived(fieldsFor(guessed, customValue, ['type']));
  const customParsed = $derived.by(() => {
    try {
      const v = JSON.parse(customJson);
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  });
  /** The recipe as it is written: from the fields or from the JSON text. */
  const customRecipe = $derived(asJson ? customParsed : ($state.snapshot(customValue) as Record<string, unknown>));
  // A recipe from the script (`event.custom({...})`) opens with its own JSON.
  // svelte-ignore state_referenced_locally
  if (call?.json) void loadExample(call.type.id, call.json);

  /** The call with the grid written into pattern and key. */
  /** With a namespace in the settings, a recipe without an id gets `<namespace>:<result>`. */
  const autoId = $derived.by(() => {
    const ns = settings.recipeNamespace.trim();
    if (!call || !ns) return '';
    // A recipe without fields (a mod's own type) has its result in the JSON.
    const result = Object.values(call.values).find((v) => v.kind === 'item' && v.id.trim());
    const resultId = result && result.kind === 'item' ? result.id : noFields(call.type) ? resultIdOf(customRecipe) : '';
    return resultId.trim() ? `${ns}:${resultId.trim().replace(/^.*:/, '').replace(/[^a-z0-9_/.-]/g, '_')}` : '';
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
    // In the fields, an item still empty counts as missing too.
    if (!customRecipe) return { code: '', missing: ['json'], dropped: [] };
    const code = customCall(customRecipe, effective.receiver, effective.id, request.indent) + effective.extra.join('');
    return { code, missing: asJson ? [] : emptyIds(guessed, customRecipe), dropped: [] };
  });
  /** With a crafting grid, the result stands beside it (grid → arrow → result), like in the game. */
  const resultKey = $derived(grid && call ? call.type.keys.find((k) => !k.excluded && k.role === 'output') : undefined);
  /** Other vanilla types are drawn like their station: furnace, stonecutter, smithing table, shapeless grid. */
  const station = $derived(call && !grid ? stationFor(call.type.id, call.type.keys.filter((k) => !k.excluded).map((k) => k.names[0])) : null);
  const stationKeys = $derived(new Set(station ? [...station.inputs, ...(station.result ? [station.result] : [])] : []));
  const keys = $derived(
    call ? call.type.keys.filter((k) => !k.excluded && k !== resultKey && !stationKeys.has(k.names[0]) && !(grid && (k.names[0] === 'pattern' || k.names[0] === 'key'))) : [],
  );
  /** The station's slots are all filled (the arrow and the card light up). */
  const stationDone = $derived(!!station && !!written && written.missing.length === 0);

  const keyOf = (name: string) => call?.type.keys.find((k) => k.names[0] === name);
  /** The picker tab and registry a key's slot opens on. */
  function pickFor(name: string): [PickKind, string | undefined] {
    const key = keyOf(name);
    const widget = key ? catalog.keyWidget(key) : null;
    const of = widget && (widget.kind === 'list' || widget.kind === 'pattern') ? widget.of : widget;
    return of?.kind === 'ingredient' ? [of.pick as PickKind, of.registry] : ['item', undefined];
  }
  async function pickInto(name: string) {
    const chosen = await pick(...pickFor(name));
    const value = call?.values[name];
    if (chosen && value && (value.kind === 'item' || value.kind === 'ingredient')) value.id = chosen.prefix + chosen.id;
  }
  function clearKey(name: string) {
    const value = call?.values[name];
    if (value && (value.kind === 'item' || value.kind === 'ingredient')) value.id = '';
  }
  /**
   * Shapeless: nine slots over the ingredient list. The order does not matter to the game, so the
   * slots are kept here only for the eye (an item stays where it was put); the list is rebuilt from them.
   */
  let shapelessSlots = $state<string[]>(Array(9).fill(''));
  const shapelessList = $derived(station?.kind === 'shapeless' && call ? call.values[station.inputs[0]] : undefined);
  /** The list holds only plain ids, so it can be shown as slots (else the plain field is shown). */
  const shapelessPlain = $derived(shapelessList?.kind === 'list' && shapelessList.items.every((v) => v.kind === 'ingredient' || v.kind === 'item'));
  $effect(() => {
    // A list changed elsewhere (another type, a recipe read from code) fills the slots from the start.
    const ids = shapelessList?.kind === 'list' ? shapelessList.items.map(slotId) : [];
    const shown = untrack(() => shapelessSlots.filter(Boolean));
    if (ids.join('|') !== shown.join('|')) shapelessSlots = [...ids, ...Array(Math.max(0, 9 - ids.length)).fill('')];
  });
  function writeShapeless(name: string) {
    const value = call?.values[name];
    const key = keyOf(name);
    if (value?.kind !== 'list' || !key) return;
    const widget = catalog.keyWidget(key);
    if (widget.kind !== 'list') return;
    value.items = shapelessSlots.filter(Boolean).map((id) => {
      const fresh = emptyValue(widget.of);
      if (fresh.kind === 'ingredient' || fresh.kind === 'item') fresh.id = id;
      return fresh;
    });
  }
  async function pickListSlot(name: string, i: number) {
    const chosen = await pick(...pickFor(name));
    if (!chosen) return;
    shapelessSlots[i] = chosen.prefix + chosen.id;
    writeShapeless(name);
  }
  function clearListSlot(name: string, i: number) {
    shapelessSlots[i] = '';
    writeShapeless(name);
  }
  const slotId = (v: Value | undefined) => (v && (v.kind === 'item' || v.kind === 'ingredient') ? v.id : '');
  const tagPicture = (id: string) => (id.startsWith('#') ? tagIcons.get(id.slice(1)) : undefined);
  /** The result's item data dialog (enchantments, name …), by key. */
  let stackFor = $state<string | null>(null);
  /** The grid counts as filled once an item is in it and the result is set. */
  const gridDone = $derived(!!grid && grid.cells.some((c) => c.trim()) && !!written && written.missing.length === 0);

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
  /** Items whose picture did not load (a dedicated server cannot draw every item): their short name stands in. */
  const noPicture = new SvelteSet<string>();
  const cellIcon = (id: string) => (id && !/^[#@]/.test(id) && !noPicture.has(id) ? itemIcon(id) : null);
  /** Item tag → the picture of its first member that has one, so a #tag cell looks like an item. */
  let tagIcons = $state(new Map<string, string>());
  $effect(() => {
    if (!grid && !station) return;
    loadRegistry('minecraft:item')
      .then((contents) => {
        const icons = new Map(contents.entries.filter((e) => e.icon).map((e) => [e.id, e.icon as string]));
        tagIcons = new Map(contents.tags.flatMap((tag) => {
          const icon = tag.values.map((v) => icons.get(v)).find((i) => i);
          return icon ? [[tag.id, itemIcon(icon)] as [string, string]] : [];
        }));
      })
      .catch(() => {});
  });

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
  /** A missing spot in a guessed recipe (`ingredients[1].item`) as "Ingredients no. 2". */
  function missingName(path: string) {
    const { name, position } = missingField(path);
    return position === null ? keyName(name) : t('recipe.form.missingAt', { name: keyName(name), position: String(position) });
  }
  /** What is still missing in plain words: the grid's layout and letters are one thing, "items in the grid". */
  const missingText = $derived(
    written ? [...new Set(written.missing.map((n) => (grid && (n === 'pattern' || n === 'key') ? t('recipe.form.gridItems') : missingName(n))))].join(', ') : '',
  );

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

  {#snippet inputBox(name: string)}
    {@const value = call?.values[name]}
    {@const key = keyOf(name)}
    <div class="slot-box">
      {#if value && (value.kind === 'item' || value.kind === 'ingredient')}
        <StationSlot id={value.id} label={keyName(name)} tagIcon={tagPicture(value.id)} onpick={() => pickInto(name)} onclear={() => clearKey(name)} />
      {:else if value && key && call}
        <ValueField widget={catalog.keyWidget(key)} bind:value={call.values[name]} {pick} enums={catalog.enums} />
      {/if}
      <span class="slot-name">{keyName(name)}{#if key}<HelpButton entry={keyHelp(key)} />{/if}</span>
    </div>
  {/snippet}

  {#snippet resultBox(name: string)}
    {@const value = call?.values[name]}
    {@const key = keyOf(name)}
    <div class="result-box">
      {#if value && value.kind === 'item'}
        <StationSlot id={value.id} size="lg" count={value.count} label={keyName(name)} tagIcon={tagPicture(value.id)} onpick={() => pickInto(name)} onclear={() => clearKey(name)} />
        <div class="result-tools">
          <span class="slot-name">{keyName(name)}{#if key}<HelpButton entry={keyHelp(key)} />{/if}</span>
          <code class="slot-id">{value.id || t('recipe.station.empty')}</code>
          <span class="row">
            <input
              class="count"
              type="number"
              min="1"
              max="64"
              value={value.count}
              oninput={(e) => {
                if (value.kind === 'item') value.count = Math.max(1, Number((e.currentTarget as HTMLInputElement).value) || 1);
              }}
              title={t('recipe.form.count')}
              aria-label={t('recipe.form.count')}
            />
            <button type="button" class="quiet small" class:set={value.components !== ''} onclick={() => (stackFor = name)} title={value.components || t('item.open')} aria-label={t('item.open')}>⚙</button>
          </span>
        </div>
      {:else if value && key && call}
        <div class="result-tools wide">
          <span class="slot-name">{keyName(name)}{#if key}<HelpButton entry={keyHelp(key)} />{/if}</span>
          <ValueField widget={catalog.keyWidget(key)} bind:value={call.values[name]} {pick} enums={catalog.enums} />
        </div>
      {/if}
    </div>
  {/snippet}


<FormShell mode={formMode.current} icon="minecraft:crafting_table" title={editing ? t('recipe.form.edit') : t('recipe.form.title')} onclose={cancel}>
    <div class="type-bar">
      {#if call}
        {@const typeIcon = recipeTypeIcon(call.type.id)}
        <span class="type-name">
          {#if typeIcon}<Icon srcs={[itemIcon(typeIcon), textureUrl('minecraft', workstationFace(typeIcon))]} kind="recipe" size={20} />{/if}
          <b>{recipeTypeName(call.type.id)}</b>
          <code class="type">{call.type.id}</code>
        </span>
        <button type="button" class="quiet small" onclick={() => (call = null)}>{t('recipe.form.changeType')}</button>
      {/if}
      <span class="spacer"></span>
      <HelpToggle />
    </div>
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
          {@const typeIcon = recipeTypeIcon(type.id)}
          <li>
            <button type="button" class="type-row" onclick={() => chooseType(type)} title={typeHelp?.text}>
              <span class="type-icon">{#if typeIcon}<Icon srcs={[itemIcon(typeIcon), textureUrl('minecraft', workstationFace(typeIcon))]} kind="recipe" size={20} lazy />{:else}<Icon srcs={[]} kind="recipe" size={20} />{/if}</span>
              <b class="type-label">{recipeTypeName(type.id)}</b>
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
          <div class="guess-head">
            {#if guessing}
              <Loading inline text={t('recipe.guess.loading')} />
            {:else if guessed.length}
              <span class="muted">{t('recipe.guess.note')} <HelpButton entry={helpFor(['help.recipe.guess'])} /></span>
              <button type="button" class="quiet small" onclick={toggleJson} disabled={asJson && !customParsed}>{asJson ? t('recipe.guess.asForm') : t('recipe.guess.asJson')}</button>
            {/if}
          </div>
          {#if !asJson && guessed.length}
            <HelpText entry={helpFor(['help.recipe.guess'])} />
            {#each customFields.filter((f) => customValue[f.name] !== undefined) as field (field.name)}
              {@const fieldHelp = helpFor([`help.recipe.key.${field.name}`])}
              <div class="field">
                <span class="label">
                  <FieldName friendly={labelFor([`label.recipe.key.${field.name}`])} code={field.name} />
                  {#if field.optional}<span class="muted">{t('recipe.form.optional')}</span>{/if}
                  <HelpButton entry={fieldHelp} />
                  {#if field.optional}
                    <button type="button" class="quiet small" onclick={() => delete customValue[field.name]} title={t('recipe.form.remove')} aria-label={t('recipe.form.remove')}>×</button>
                  {/if}
                </span>
                <GuessField shape={field.shape} bind:value={customValue[field.name]} name={field.name} {pick} />
                <HelpText entry={fieldHelp} />
              </div>
            {/each}
            {@const absent = customFields.filter((f) => customValue[f.name] === undefined)}
            {#if absent.length}
              <div class="field">
                <span class="label">{t('recipe.guess.more')}</span>
                <span class="adds">
                  {#each absent as field (field.name)}
                    <button type="button" class="quiet small" onclick={() => (customValue[field.name] = emptyFor(field.shape))}>+ {labelFor([`label.recipe.key.${field.name}`]) ?? field.name}</button>
                  {/each}
                </span>
              </div>
            {/if}
          {:else if !guessing}
            <div class="field">
              <span class="label">{t('recipe.form.json')} <HelpButton entry={helpFor(['help.recipe.json'])} /></span>
              <textarea class="json" bind:value={customJson} spellcheck="false" rows="12"></textarea>
              <HelpText entry={helpFor(['help.recipe.json'])} />
              {#if !customParsed}<span class="warn">{t('recipe.form.jsonBroken')}</span>{/if}
            </div>
          {/if}
        {/if}
        {#if station && call}
          <div class="field">
            <span class="label">{t(`recipe.station.${station.kind}` as 'recipe.station.cooking')}</span>
            <div class="craft station {station.kind}" class:done={stationDone}>
              {#if station.kind === 'shapeless'}
                {@const name = station.inputs[0]}
                {#if shapelessPlain}
                  <div class="grid" style:grid-template-columns="repeat(3, 40px)">
                    {#each shapelessSlots as id, i (i)}
                      <StationSlot {id} label={keyName(name)} tagIcon={tagPicture(id)} onpick={() => pickListSlot(name, i)} onclear={() => clearListSlot(name, i)} />
                    {/each}
                  </div>
                {:else}
                  <ValueField widget={catalog.keyWidget(keyOf(name)!)} bind:value={call.values[name]} {pick} enums={catalog.enums} />
                {/if}
              {:else}
                <div class="inputs" class:column={station.kind === 'cooking'}>
                  {#each station.inputs as name (name)}
                    {@render inputBox(name)}
                  {/each}
                  {#if station.kind === 'cooking'}<span class="flame" style:--fire={`url(${textureUrl('minecraft', 'block/fire_0')})`} aria-hidden="true"></span>{/if}
                </div>
              {/if}
              {#if station.result}
                <span class="arrow" aria-hidden="true">➜</span>
                {@render resultBox(station.result)}
              {/if}
            </div>
            <span class="hint">{t('recipe.station.hint')}</span>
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
            <div class="craft" class:done={gridDone}>
            <div class="grid" style:grid-template-columns={`repeat(${grid.size}, 40px)`}>
              {#each grid.cells as id, i (i)}
                {@const icon = cellIcon(id)}
                {@const tagIcon = id.startsWith('#') ? tagIcons.get(id.slice(1)) : undefined}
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
                  {#if icon}<img src={icon} alt="" onerror={() => noPicture.add(id)} />{:else if tagIcon}<img src={tagIcon} alt={id} /><span class="badge">#</span>{:else if id}<span class="tag">{id.startsWith('#') ? '#' : ''}{id.replace(/^.*[:/]/, '')}</span>{/if}
                </button>
              {/each}
            </div>
            {#if resultKey && call}
              <span class="arrow" aria-hidden="true">➜</span>
              {@render resultBox(resultKey.names[0])}
            {/if}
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

    {/if}

  {#snippet side()}
    {#if !call}<p class="muted">{t('recipe.form.sideChoose')}</p>{/if}
    <EffectNote effect="reload" />
    {#if written}
        <pre class="preview">{written.code}</pre>
        {#if written.missing.length}<p class="warn">{t('recipe.form.missing', { keys: missingText })}</p>{/if}
        {#if written.dropped.length}<p class="warn">{t('recipe.form.dropped', { keys: written.dropped.map(keyName).join(', ') })}</p>{/if}
      {/if}
  {/snippet}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={cancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={apply} disabled={!written || written.missing.length > 0 || applying}>{formMode.current === 'page' ? t('form.save') : editing ? t('recipe.form.apply') : t('recipe.form.insert')}</button>
  {/snippet}
</FormShell>

{#if stackFor && call}
  {@const value = call.values[stackFor]}
  {#if value?.kind === 'item'}
    <ItemStackEditor
      id={value.id}
      components={value.components}
      {pick}
      onsave={(components) => {
        if (value.kind === 'item') value.components = components;
        stackFor = null;
      }}
      oncancel={() => (stackFor = null)}
    />
  {/if}
{/if}

<style>
  .type-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }
  .spacer {
    flex: 1;
  }
  .type {
    color: var(--brand);
    font-family: var(--font-mono);
  }
  .filter,
  .id-input {
    font-family: var(--font-mono) !important;
    width: 100%;
    box-sizing: border-box;
  }
  .filter {
    margin-bottom: 8px;
  }
  .alias {
    font: 12px var(--font-mono);
    color: var(--text-muted);
    padding: 0 6px;
    background: var(--surface-2);
    white-space: nowrap;
  }
  .guess-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .adds {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .json {
    font: 13px var(--font-mono) !important;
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
    color: var(--text);
    font-weight: 400;
    border-radius: 0;
    border-left: 3px solid transparent;
    padding: 6px 8px;
    transition: background var(--dur-fast) var(--ease);
  }
  .type-row:hover {
    background: var(--brand-tint);
    border-left-color: var(--brand);
  }
  .type-row {
    align-items: center;
    /* On a narrow page the fields it needs move to their own line instead of a thin column. */
    flex-wrap: wrap;
    row-gap: 2px;
  }
  .type-row code {
    font: 12px var(--font-mono);
    color: var(--text-faint);
    overflow-wrap: anywhere;
  }
  .type-row .muted {
    flex: 1 0 12em;
  }
  .type-icon {
    width: 20px;
    height: 20px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
  }
  .type-label {
    font-weight: 600;
    white-space: nowrap;
  }
  .type-name {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .type-name .type {
    font-size: 12px;
    color: var(--text-faint);
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .label select {
    font-weight: normal;
  }
  .role {
    font: 12px var(--font-mono);
    font-weight: normal;
    padding: 0 6px;
    background: var(--surface-2);
    color: var(--text-muted);
  }
  .role.input {
    color: var(--server);
  }
  .role.output {
    color: var(--warn);
  }
  /* Grid → arrow → result in one row, like the crafting table in the game. */
  .craft {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 18px;
    padding: 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    transition: border-color var(--dur) var(--ease), box-shadow var(--dur) var(--ease);
  }
  .craft.done {
    border-color: color-mix(in srgb, var(--brand) 60%, transparent);
    box-shadow: 0 0 16px color-mix(in srgb, var(--brand) 22%, transparent);
  }
  .arrow {
    font-size: 26px;
    color: var(--text-faint);
    transition: color var(--dur) var(--ease), transform var(--dur) var(--ease);
  }
  .done .arrow {
    color: var(--brand);
    transform: translateX(3px);
  }
  .result-box {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .result-tools {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .result-tools.wide {
    flex: 1;
    min-width: 240px;
  }
  .result-tools .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .result-tools .count {
    width: 64px;
  }
  .result-tools .set {
    color: var(--brand);
  }
  .slot-id {
    font: 12px var(--font-mono);
    color: var(--text-faint);
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .slot-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .slot-name {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 12px;
    line-height: 1.25;
    color: var(--text-muted);
  }
  /* Under a slot the name wraps, so three smithing slots and the result still fit in one row. */
  .slot-box .slot-name {
    max-width: 84px;
    text-align: center;
  }
  .result-tools .slot-name {
    justify-content: flex-start;
    white-space: nowrap;
  }
  .inputs {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  .inputs.column {
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  /* In the furnace the name sits above the slot and the flame below it, like in the game. */
  .inputs.column .slot-box {
    flex-direction: column-reverse;
  }
  /* The game's fire, its first frame standing still (the texture is a strip of frames). */
  .flame {
    width: 24px;
    height: 24px;
    background: var(--fire) top / 24px auto no-repeat;
    image-rendering: pixelated;
  }
  .grid {
    display: grid;
    gap: 0;
    width: max-content;
  }
  .cell {
    position: relative;
    width: 40px;
    height: 40px;
    padding: 0;
    display: grid;
    place-items: center;
    overflow: hidden;
    background: var(--slot);
    border-radius: 0;
    box-shadow:
      inset 2px 2px 0 var(--slot-dark),
      inset -2px -2px 0 var(--slot-light);
  }
  .cell:hover:not(:disabled) {
    background: var(--slot-hover);
  }
  .cell img {
    width: 30px;
    height: 30px;
    image-rendering: pixelated;
    animation: item-pop var(--dur) var(--ease);
    transition: transform var(--dur-fast) var(--ease);
  }
  .cell:hover img {
    transform: translateY(-2px);
  }
  .tag {
    max-width: 36px;
    font: 9px/1.1 var(--font-mono);
    text-align: center;
    overflow-wrap: anywhere;
    color: var(--slot-dark);
  }
  /* Marks a cell that takes any item of a tag. */
  .badge {
    position: absolute;
    right: 2px;
    bottom: 1px;
    font: bold 11px/1 var(--font-mono);
    color: #fff;
    text-shadow: 1px 1px 0 #3f3f3f;
    pointer-events: none;
  }
</style>
