<script lang="ts">
  import FormShell from '../ui/FormShell.svelte';
  // The data of one item stack: enchantments, name, lore, attributes … written as the component
  // list after its id (`minecraft:diamond_sword[enchantments=...]`). Components the form does not
  // know stay as written. On Minecraft 1.20 the same form writes the item's NBT (`{display:{…}}`).
  import { t } from '../i18n.svelte';
  import { helpFor } from '../help.svelte';
  import HelpButton from '../help/HelpButton.svelte';
  import HelpText from '../help/HelpText.svelte';
  import HelpToggle from '../help/HelpToggle.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import IdInput from './IdInput.svelte';
  import TextPreview from './TextPreview.svelte';
  import { TEXT_COLORS } from '../loot/modifiers';
  import { hasFeature } from '../target/features';
  import { NBT_SLOTS, readNbt, writeNbt } from './nbt';
  import { OPERATIONS, plainText, RARITIES, readComponents, SLOTS, writeComponents, type StackComponents, type StyledText } from './components';

  interface Props {
    id: string;
    components: string;
    pick: (kind: PickKind, registry?: string) => Promise<Pick | null>;
    onsave: (components: string) => void;
    oncancel: () => void;
  }

  let { id, components, pick, onsave, oncancel }: Props = $props();

  // NBT on Minecraft 1.20, a component list on 1.21.
  const nbt = !hasFeature('dataComponents');
  // Mounted fresh each time: the start value is read once on purpose.
  // svelte-ignore state_referenced_locally
  const start = (() => {
    try {
      const model = nbt ? readNbt(components) : readComponents(components);
      // Empty names have fields to type into; writing leaves them out again.
      model.customName ??= plainText();
      model.itemName ??= plainText();
      return { model, error: false };
    } catch {
      return { model: null, error: true };
    }
  })();
  let model = $state<StackComponents | null>(start.model);
  // svelte-ignore state_referenced_locally
  let rawText = $state(components);

  const written = $derived(model ? (nbt ? writeNbt(model) : writeComponents(model)) : rawText.trim());
  const displayId = $derived(id.replace(/^minecraft:/, ''));
  const RARITY_COLOR: Record<string, string> = { common: 'white', uncommon: 'yellow', rare: 'aqua', epic: 'light_purple' };
  const preview = $derived.by(() => {
    if (!model) return [];
    const name: StyledText = model.customName?.text ? model.customName : model.itemName?.text ? model.itemName : plainText(displayId);
    const lines: { text: StyledText; fallbackColor?: string; italicByDefault?: boolean }[] = [
      { text: name, fallbackColor: model.rarity ? RARITY_COLOR[model.rarity] : model.enchantments.length ? 'aqua' : 'white', italicByDefault: !!model.customName?.text },
    ];
    for (const e of model.enchantments) if (e.id) lines.push({ text: plainText(`${e.id.replace(/^.*:/, '')} ${roman(e.level)}`), fallbackColor: 'gray' });
    for (const l of model.lore) if (l.text) lines.push({ text: l, fallbackColor: 'dark_purple', italicByDefault: true });
    if (model.unbreakable) lines.push({ text: plainText(t('item.unbreakable')), fallbackColor: 'blue' });
    return lines;
  });
  const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] ?? String(n);

  const h = (key: string) => helpFor([`help.item.${key}`]);
  const num = (e: Event): number | '' => {
    const text = (e.currentTarget as HTMLInputElement).value;
    return text === '' ? '' : Number(text);
  };
  const enchantPick = (k: PickKind) => pick(k, 'minecraft:enchantment');
  const attributePick = (k: PickKind) => pick(k, 'minecraft:attribute');
</script>

{#snippet styled(text: StyledText, onremove?: () => void)}
  <span class="row">
    <input class="grow" bind:value={text.text} spellcheck="false" />
    <select bind:value={text.color} aria-label={t('form.tooltip.color')}>
      <option value="">{t('form.tooltip.plain')}</option>
      {#each TEXT_COLORS as color (color)}<option value={color}>{color}</option>{/each}
    </select>
    <label class="check" title={t('loot.text.italic')}>
      <input type="checkbox" checked={text.italic === true} onchange={(e) => (text.italic = (e.currentTarget as HTMLInputElement).checked ? true : text.italic === null ? null : false)} /><i>I</i>
    </label>
    <label class="check" title={t('item.bold')}><input type="checkbox" bind:checked={text.bold} /><b>B</b></label>
    {#if onremove}<button type="button" class="quiet small" onclick={onremove} aria-label={t('recipe.form.remove')}>×</button>{/if}
  </span>
{/snippet}

<!-- Always a window: it opens from a field inside another form. -->
<FormShell mode="overlay" icon={id || undefined} title={t('item.title')} text={id || '?'} onclose={oncancel}>
    <div class="form-tools"><HelpToggle /></div>

    {#if model}
        <div class="fields">
          <div class="field top">
            <span class="label">{t('item.enchantments')} <HelpButton entry={h('enchantments')} /></span>
            <span class="column">
              {#each model.enchantments as e, i (i)}
                <span class="row">
                  <IdInput bind:value={e.id} kind="other" pick={enchantPick} placeholder="minecraft:sharpness" />
                  <span class="muted">{t('loot.field.level')}</span>
                  <input class="small-num" type="number" min="1" max="255" step="1" bind:value={e.level} />
                  <button type="button" class="quiet small" onclick={() => model?.enchantments.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
                </span>
              {/each}
              <button type="button" class="quiet small add" onclick={() => model?.enchantments.push({ id: '', level: 1 })}>+ {t('recipe.form.add')}</button>
            </span>
            <HelpText entry={h('enchantments')} />
          </div>

          <div class="field">
            <span class="label">{t('item.customName')} <HelpButton entry={h('customName')} /></span>
            {@render styled(model.customName!)}
            <HelpText entry={h('customName')} />
          </div>
          {#if !nbt}
          <div class="field">
            <span class="label">{t('item.itemName')} <HelpButton entry={h('itemName')} /></span>
            {@render styled(model.itemName!)}
            <HelpText entry={h('itemName')} />
          </div>
          {/if}

          <div class="field top">
            <span class="label">{t('item.lore')} <HelpButton entry={h('lore')} /></span>
            <span class="column">
              {#each model.lore as line, i (i)}
                {@render styled(line, () => model?.lore.splice(i, 1))}
              {/each}
              <button type="button" class="quiet small add" onclick={() => model?.lore.push(plainText())}>+ {t('recipe.form.add')}</button>
            </span>
            <HelpText entry={h('lore')} />
          </div>

          <div class="field">
            <span class="label">{t('item.flags')} <HelpButton entry={h('flags')} /></span>
            <span class="row">
              <label class="check"><input type="checkbox" bind:checked={model.unbreakable} />{t('item.unbreakable')}</label>
              {#if !nbt}
              <label class="check">
                {t('item.glint')}
                <select value={model.glint === null ? '' : String(model.glint)} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; if (model) model.glint = v === '' ? null : v === 'true'; }}>
                  <option value="">{t('recipe.form.unset')}</option>
                  <option value="true">{t('recipe.form.yes')}</option>
                  <option value="false">{t('recipe.form.no')}</option>
                </select>
              </label>
              <label class="check">
                {t('item.rarity')}
                <select bind:value={model.rarity}>
                  <option value="">{t('recipe.form.unset')}</option>
                  {#each RARITIES as r (r)}<option value={r}>{r}</option>{/each}
                </select>
              </label>
              {/if}
            </span>
            <HelpText entry={h('flags')} />
          </div>

          <div class="field">
            <span class="label">{t('item.numbers')} <HelpButton entry={h('numbers')} /></span>
            <span class="row">
              <label class="check">{t('item.damage')} <input class="small-num" type="number" min="0" step="1" value={model.damage} oninput={(e) => model && (model.damage = num(e))} /></label>
              <label class="check">{t('item.customModelData')} <input class="small-num" type="number" step="1" value={model.customModelData} oninput={(e) => model && (model.customModelData = num(e))} /></label>
            </span>
            <HelpText entry={h('numbers')} />
          </div>

          <div class="field top">
            <span class="label">{t('item.attributes')} <HelpButton entry={h('attributes')} /></span>
            <span class="column">
              {#each model.attributes as a, i (i)}
                <span class="row">
                  <IdInput bind:value={a.attribute} kind="other" pick={attributePick} placeholder="minecraft:generic.attack_damage" />
                  <input class="small-num" type="number" step="any" bind:value={a.amount} aria-label={t('item.amount')} />
                  <select bind:value={a.operation} aria-label={t('item.operation')}>
                    {#each OPERATIONS as op (op)}<option value={op}>{t(`item.op.${op}` as 'item.op.add_value')}</option>{/each}
                  </select>
                  <select bind:value={a.slot} aria-label={t('item.slot')}>
                    {#each nbt ? NBT_SLOTS : SLOTS as slot (slot)}<option value={slot}>{t(`item.slot.${slot}` as 'item.slot.any')}</option>{/each}
                  </select>
                  <button type="button" class="quiet small" onclick={() => model?.attributes.splice(i, 1)} aria-label={t('recipe.form.remove')}>×</button>
                </span>
              {/each}
              <button type="button" class="quiet small add" onclick={() => model?.attributes.push({ attribute: '', amount: 1, operation: 'add_value', slot: 'mainhand', id: '' })}>+ {t('recipe.form.add')}</button>
            </span>
            <HelpText entry={h('attributes')} />
          </div>

          {#if model.other.length}
            <div class="field top">
              <span class="label">{t('item.other')}</span>
              <code class="other">{model.other.map((c) => (c.raw ? `${c.key}${nbt ? ':' : '='}${c.raw}` : c.key)).join('\n')}</code>
            </div>
          {/if}
        </div>
    {:else}
      <p class="warn">{t(nbt ? 'item.nbtUnreadable' : 'item.unreadable')}</p>
      <textarea bind:value={rawText} rows="4" spellcheck="false"></textarea>
    {/if}


  {#snippet side()}
    {#if model}<TextPreview lines={preview} />{/if}
    <pre class="preview">{id}{nbt && written ? ' ' : ''}{written}</pre>
  {/snippet}

  {#snippet footer()}
    <button type="button" class="secondary" onclick={oncancel}>{t('dialog.cancel')}</button>
    <button type="button" onclick={() => onsave(written)}>{t('recipe.form.apply')}</button>
  {/snippet}
</FormShell>

<style>
  .fields {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
  }
  /* Id fields keep room for a whole id next to the other inputs. */
  .row > :global(.id) {
    flex: 1 1 200px;
    min-width: 160px;
  }
  .small-num {
    width: 70px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 13.5px;
    color: var(--text-muted);
  }
  .other {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 13px;
    white-space: pre-wrap;
    word-break: break-all;
    color: var(--text-muted);
  }
</style>
