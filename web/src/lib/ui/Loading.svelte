<script lang="ts">
  import { t } from '../i18n.svelte';

  interface Props {
    /** What is being loaded, in words. Without it a plain "Loading …". */
    text?: string;
    /** `inline` for a list row or a line inside a field; the default fills a little space. */
    inline?: boolean;
  }

  let { text, inline = false }: Props = $props();
  const shown = $derived(text ?? t('loading'));
</script>

<span class="loading" class:inline role="status">
  <span class="blocks" aria-hidden="true"><i></i><i></i><i></i></span>
  <span class="text">{shown}</span>
</span>

<style>
  .loading {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 18px 4px;
    color: var(--text-muted);
    font-size: 14px;
    animation: fade-in var(--dur-slow) var(--ease) both;
    /* Quick loads never flash it. */
    animation-delay: 150ms;
  }

  .loading.inline {
    display: inline-flex;
    padding: 2px 0;
  }

  .blocks {
    display: inline-flex;
    gap: 3px;
  }

  i {
    width: 7px;
    height: 7px;
    background: var(--brand-strong);
    box-shadow: inset -2px -2px 0 var(--brand-deep);
    animation: bob 900ms var(--ease) infinite;
  }

  i:nth-child(2) {
    animation-delay: 150ms;
  }

  i:nth-child(3) {
    animation-delay: 300ms;
  }

  @keyframes bob {
    0%,
    100% {
      transform: none;
      opacity: 0.5;
    }
    40% {
      transform: translateY(-4px);
      opacity: 1;
    }
  }
</style>
