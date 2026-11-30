<script lang="ts">
  import { t } from '../i18n.svelte';
  import { monaco } from '../monaco';

  interface Props {
    code: string;
  }

  let { code }: Props = $props();
  let html = $state('');
  let copied = $state(false);

  // Monaco's own colouring, so examples look like the editor. It escapes the text itself.
  $effect(() => {
    const source = code;
    monaco.editor.colorize(source, 'javascript', { tabSize: 2 }).then((result) => {
      if (source === code) html = result;
    });
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch {
      // Clipboard access can be refused; the code is still there to select by hand.
    }
  }
</script>

<div class="example">
  <!-- eslint-disable-next-line svelte/no-at-html-tags -->
  <pre>{#if html}{@html html}{:else}{code}{/if}</pre>
  <button class="quiet copy" onclick={copy}>{copied ? t('wiki.copied') : t('wiki.copy')}</button>
</div>

<style>
  .example {
    position: relative;
    margin: 8px 0;
  }
  pre {
    margin: 0;
    padding: 10px 12px;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow-x: auto;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
    line-height: 1.5;
  }
  .copy {
    position: absolute;
    top: 4px;
    right: 4px;
    font-size: 12px;
    opacity: 0;
  }
  .example:hover .copy,
  .copy:focus {
    opacity: 1;
  }
</style>
