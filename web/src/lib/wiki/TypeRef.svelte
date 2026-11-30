<script lang="ts" module>
  import { knownClasses } from './data';

  // Loaded once, the first time any type is shown.
  let known = $state<Set<string>>(new Set());
  let started = false;
  function ensureKnown() {
    if (started) return;
    started = true;
    knownClasses()
      .then((set) => (known = set))
      .catch(() => (started = false)); // Without the index, types simply stay unlinked.
  }
</script>

<script lang="ts">
  import { typeParts } from './data';
  import { wikiHref } from './route.svelte';

  interface Props {
    type: string;
  }

  let { type }: Props = $props();
  const parts = $derived(typeParts(type));
  ensureKnown();
</script>

<span class="type" title={type}
  >{#each parts as part, i (i)}{#if part.className && known.has(part.className.replace(/\[\]$/, ''))}<a
        href={wikiHref('class', part.className)}>{part.text}</a
      >{:else}{part.text}{/if}{/each}</span
>

<style>
  .type {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    color: var(--code-type);
  }
  a {
    color: inherit;
    text-decoration: underline dotted;
  }
  a:hover {
    text-decoration: underline;
  }
</style>
