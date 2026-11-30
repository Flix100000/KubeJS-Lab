<script lang="ts">
  // A piece of the table as JSON text, for what the form has no fields for. Only valid JSON is
  // passed on; while the text does not parse, the field shows red and the table keeps the old value.
  import { t } from '../i18n.svelte';
  import type { Json } from './model';

  interface Props {
    value: Json;
    onchange: (value: Json) => void;
    placeholder?: string;
  }

  let { value, onchange, placeholder = '' }: Props = $props();

  const format = (v: Json) => (v === undefined ? '' : JSON.stringify(v, null, 2));
  // svelte-ignore state_referenced_locally
  let text = $state(format(value));
  let bad = $state(false);

  function input(next: string) {
    text = next;
    if (next.trim() === '') {
      bad = false;
      onchange(undefined);
      return;
    }
    try {
      onchange(JSON.parse(next));
      bad = false;
    } catch {
      bad = true;
    }
  }
</script>

<textarea
  class:bad
  value={text}
  oninput={(e) => input((e.currentTarget as HTMLTextAreaElement).value)}
  rows={Math.min(10, Math.max(2, text.split('\n').length))}
  spellcheck="false"
  {placeholder}
  title={bad ? t('loot.json.invalid') : ''}
></textarea>

<style>
  textarea {
    width: 100%;
    box-sizing: border-box;
    font: 13px ui-monospace, 'Cascadia Code', Consolas, monospace;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 6px;
    resize: vertical;
  }
  .bad {
    border-color: var(--error);
  }
</style>
