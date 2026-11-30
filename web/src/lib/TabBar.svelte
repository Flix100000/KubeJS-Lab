<script lang="ts" module>
  export interface Tab {
    path: string;
    dirty: boolean;
    errors: boolean;
  }
</script>

<script lang="ts">
  import { t } from './i18n.svelte';

  interface Props {
    tabs: Tab[];
    current: string | null;
    onselect: (path: string) => void;
    onclose: (path: string) => void;
  }

  let { tabs, current, onselect, onclose }: Props = $props();

  const name = (path: string) => path.slice(path.lastIndexOf('/') + 1);
  /** Two open files with the same name get their folder added, so they can be told apart. */
  const label = (path: string) => {
    const same = tabs.filter((tab) => name(tab.path) === name(path)).length > 1;
    if (!same) return name(path);
    const parts = path.split('/');
    return parts.length > 1 ? `${parts[parts.length - 2]}/${name(path)}` : name(path);
  };
</script>

<div class="tabs" role="tablist" aria-label={t('tabs.label')}>
  {#each tabs as tab (tab.path)}
    <div
      class="tab"
      class:active={tab.path === current}
      role="tab"
      tabindex="0"
      aria-selected={tab.path === current}
      title={tab.path}
      onclick={() => onselect(tab.path)}
      onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && onselect(tab.path)}
      onauxclick={(e) => e.button === 1 && (e.preventDefault(), onclose(tab.path))}
    >
      <span class="name" class:errors={tab.errors}>{label(tab.path)}</span>
      <button
        class="close"
        class:dirty={tab.dirty}
        aria-label={t('tabs.close', { name: name(tab.path) })}
        title={tab.dirty ? t('tabs.unsaved') : t('tabs.close', { name: name(tab.path) })}
        onclick={(e) => (e.stopPropagation(), onclose(tab.path))}
      ></button>
    </div>
  {/each}
</div>

<style>
  .tabs {
    display: flex;
    overflow-x: auto;
    background: var(--bar);
    border-bottom: 1px solid var(--line);
    min-height: 33px;
    scrollbar-width: thin;
  }
  .tab {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 6px 0 12px;
    border-right: 1px solid var(--line);
    color: var(--text-muted);
    cursor: pointer;
    white-space: nowrap;
    user-select: none;
  }
  .tab:hover {
    background: var(--surface-2);
  }
  .tab {
    animation: rise-in var(--dur) var(--ease);
    transition:
      background var(--dur-fast) var(--ease),
      color var(--dur-fast) var(--ease),
      box-shadow var(--dur) var(--ease);
  }
  .tab.active {
    background: var(--bg);
    color: var(--text);
    box-shadow: inset 0 2px 0 var(--brand);
  }
  .name.errors {
    color: var(--error);
    text-decoration: underline wavy var(--error);
    text-underline-offset: 3px;
  }
  .close {
    position: relative;
    width: 18px;
    height: 18px;
    padding: 0;
    background: none;
    border-radius: var(--radius);
  }
  /* A cross, or a dot while there are unsaved changes (the cross shows on hover). */
  .close::before {
    content: '×';
    color: var(--text-muted);
    font-size: 15px;
    line-height: 18px;
    visibility: hidden;
  }
  .tab:hover .close::before,
  .tab.active .close::before {
    visibility: visible;
  }
  .close.dirty::before {
    content: '●';
    font-size: 10px;
    color: var(--text);
    visibility: visible;
  }
  .close.dirty:hover::before {
    content: '×';
    font-size: 15px;
  }
  .close:hover {
    background: var(--surface-2);
  }
</style>
