<script lang="ts">
  import EmptyState from '../ui/EmptyState.svelte';
  import Loading from '../ui/Loading.svelte';
  // Everything this pack changes as cards, grouped by what it is. A click opens its form.
  import { itemIcon } from '../api';
  import { t } from '../i18n.svelte';
  import { PACK_SECTIONS, scanPack, type PackCard, type PackSection } from './scan';
  import { packFocus } from './packFocus.svelte';

  interface Props {
    /** All files under kubejs/. */
    paths: string[];
    read: (path: string) => Promise<string>;
    onopen: (card: PackCard) => void;
    onstart: () => void;
    /** Why the files could not be listed (no permission, error); then there is nothing to scan. */
    unreadable?: string | null;
  }
  let { paths, read, onopen, onstart, unreadable = null }: Props = $props();

  let cards = $state<PackCard[]>([]);
  let scanning = $state(true);
  let filter = $state(packFocus.query);
  packFocus.query = '';
  // Opened from a number on the main menu: only that section, until "show everything".
  let only = $state<PackSection | null>(packFocus.section);
  packFocus.section = null;

  $effect(() => {
    const list = paths;
    let live = true;
    scanning = true;
    scanPack(list, read).then((found) => {
      if (!live) return;
      cards = found;
      scanning = false;
    });
    return () => (live = false);
  });

  const fileName = (path: string) => path.split('/').pop() ?? path;
  const kindLabel = (card: PackCard) =>
    card.kind.startsWith('reg:') ? t('pack.kind.created', { registry: card.kind.slice(4) }) : t(`pack.kind.${card.kind}` as 'pack.kind.rule');
  const detailText = (card: PackCard) =>
    card.section === 'rules' && card.detail ? t(`rule.trigger.${card.detail}` as 'rule.trigger.loggedIn') : (card.detail ?? '');
  /** The big line: the id, or for a rule what triggers it. */
  const mainText = (card: PackCard) => (card.section === 'rules' ? detailText(card) : card.title || detailText(card) || fileName(card.path));
  /** The small line under it: a rule's target, an object's name. */
  const subText = (card: PackCard) => (card.section === 'rules' ? card.title : card.title ? detailText(card) : '');
  const words = $derived(filter.toLowerCase().split(/\s+/).filter(Boolean));
  const shown = $derived(
    cards.filter((c) => {
      const text = `${c.title} ${kindLabel(c)} ${detailText(c)} ${c.path}`.toLowerCase();
      return words.every((w) => text.includes(w));
    }),
  );
  const sections = $derived(PACK_SECTIONS.filter((s) => only === null || s === only).map((s) => ({ id: s, cards: shown.filter((c) => c.section === s) })).filter((s) => s.cards.length));
</script>

<div class="pack">
  <header>
    <h1>{t('pack.title')}</h1>
    <p class="intro">{t('pack.intro', { count: String(cards.length) })}</p>
    <!-- svelte-ignore a11y_autofocus -->
    <div class="find">
      <input class="search" bind:value={filter} placeholder={t('pack.search')} spellcheck="false" autofocus />
      {#if only}
        <button type="button" class="only" onclick={() => (only = null)} title={t('pack.showAll')}>
          {t('pack.onlySection', { section: t(`pack.section.${only}` as 'pack.section.objects') })} <span aria-hidden="true">✕</span>
        </button>
      {/if}
    </div>
  </header>

  {#if unreadable}
    <div class="empty">
      <p>{unreadable}</p>
    </div>
  {:else if scanning}
    <Loading text={t('pack.scanning')} />
  {:else if cards.length === 0}
    <div class="empty">
      <p>{t('pack.empty')}</p>
      <button type="button" onclick={onstart}>{t('pack.toStart')}</button>
    </div>
  {:else}
    {#each sections as section (section.id)}
      <section>
        <h2>{t(`pack.section.${section.id}` as 'pack.section.objects')} <span class="count">{section.cards.length}</span></h2>
        <div class="cards">
          {#each section.cards as card (`${card.path}:${card.line}:${card.title}:${card.kind}`)}
            <button type="button" class="card" onclick={() => onopen(card)} title={`${card.path}:${card.line}`}>
              <span class="icon">
                {#if card.icon}<img src={itemIcon(card.icon)} alt="" width="24" height="24" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />{/if}
              </span>
              <span class="text">
                <span class="kind">{kindLabel(card)}</span>
                <span class="name">{mainText(card)}</span>
                {#if subText(card)}<span class="detail">{subText(card)}</span>{/if}
                <span class="file">{fileName(card.path)}{card.line > 1 ? `:${card.line}` : ''}</span>
              </span>
            </button>
          {/each}
        </div>
      </section>
    {/each}
    {#if sections.length === 0}<EmptyState icon="minecraft:writable_book" title={t('pack.nothing')} />{/if}
  {/if}
</div>

<style>
  .pack {
    max-width: 1200px;
    margin: 0 auto;
    padding: 24px 24px 48px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h1 {
    margin: 0;
    font: 600 26px/1.15 var(--font-pixel);
  }
  .intro {
    margin: 0;
    color: var(--text-muted);
  }
  .find {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .only {
    padding: 6px 10px;
    background: var(--brand-tint);
    color: var(--text);
    font-size: 13.5px;
    font-weight: 500;
    border-radius: var(--radius);
    box-shadow: none;
  }
  .only:hover:not(:disabled) {
    background: var(--brand-tint-2);
  }
  .search {
    flex: 1;
    max-width: 420px;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 7px 10px;
  }
  .empty {
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: flex-start;
    color: var(--text-muted);
  }
  .empty p {
    margin: 0;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .count {
    font-weight: 400;
    margin-left: 4px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 8px;
  }
  .card {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 11px;
    text-align: left;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: var(--text);
    cursor: pointer;
    min-width: 0;
      transition: background var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease);
  }
  .card:hover {
    background: var(--surface-2);
    border-color: var(--brand);
    transform: translateY(-2px);
  }
  .icon {
    width: 24px;
    height: 24px;
    flex: none;
  }
  .icon img {
    image-rendering: pixelated;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }
  .kind {
    font-size: 12px;
    color: var(--brand);
  }
  .name {
    font-weight: 600;
    word-break: break-all;
  }
  .detail,
  .file {
    font-size: 12px;
    color: var(--text-muted);
    word-break: break-all;
  }
</style>
