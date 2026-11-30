<script lang="ts">
  // A command line into the game: runs as the player using the editor (or as the console for the
  // console's link), with their own permissions. Shows what each command answered.
  import { runCommand } from './api';
  import { t } from './i18n.svelte';
  import { helpFor } from './help.svelte';
  import HelpText from './help/HelpText.svelte';

  interface Props {
    onclose: () => void;
    /** After a command that reloads, the problems may have changed. */
    onreloaded: () => void;
  }

  let { onclose, onreloaded }: Props = $props();

  interface Entry {
    command: string;
    ok: boolean | null;
    lines: string[];
  }

  const HISTORY_KEY = 'kjslab.console';
  let entries = $state<Entry[]>([]);
  let input = $state('');
  let running = $state(false);
  let history: string[] = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? '[]');
    } catch {
      return [];
    }
  })();
  let back = -1;
  let list: HTMLDivElement | undefined = $state();
  let field: HTMLInputElement | undefined = $state();
  $effect(() => field?.focus());

  async function run(command = input) {
    const text = command.trim();
    if (!text || running) return;
    input = '';
    back = -1;
    history = [text, ...history.filter((h) => h !== text)].slice(0, 50);
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Not remembered, still run.
    }
    const entry: Entry = { command: text.startsWith('/') ? text : `/${text}`, ok: null, lines: [] };
    entries.push(entry);
    running = true;
    try {
      const result = await runCommand(text);
      const last = entries[entries.length - 1];
      last.ok = result.ok;
      last.lines = result.lines.length ? result.lines : [result.ok ? t('console.done') : t('console.noAnswer')];
      if (/^\/?(reload|kubejs\s+reload)/.test(text)) onreloaded();
    } catch (error) {
      const last = entries[entries.length - 1];
      last.ok = false;
      last.lines = [error instanceof Error ? error.message : String(error)];
    } finally {
      running = false;
      setTimeout(() => list?.scrollTo({ top: list.scrollHeight }));
    }
  }

  function key(event: KeyboardEvent) {
    if (event.key === 'Enter') {
      event.preventDefault();
      run();
    } else if (event.key === 'ArrowUp' && history.length) {
      event.preventDefault();
      back = Math.min(history.length - 1, back + 1);
      input = history[back];
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      back = Math.max(-1, back - 1);
      input = back < 0 ? '' : history[back];
    } else if (event.key === 'Escape') {
      onclose();
    }
  }

  const QUICK = ['/reload', '/kubejs errors server', '/kubejs errors startup', '/kubejs hand'];
</script>

<section class="console" aria-label={t('console.title')}>
  <header>
    <strong>{t('console.title')}</strong>
    {#each QUICK as q (q)}
      <button type="button" class="quiet small" onclick={() => run(q)} disabled={running}>{q}</button>
    {/each}
    <span class="grow"></span>
    <button type="button" class="quiet small" onclick={() => (entries = [])}>{t('console.clear')}</button>
    <button type="button" class="quiet small" onclick={onclose} aria-label={t('dialog.cancel')}>×</button>
  </header>
  <HelpText entry={helpFor(['help.console'])} />
  <div class="out" bind:this={list}>
    {#each entries as e, i (i)}
      <div class="entry">
        <code class="cmd" class:ok={e.ok === true} class:fail={e.ok === false}>{e.command}</code>
        {#if e.ok === null}<span class="muted">{t('console.running')}</span>{/if}
        {#each e.lines as line, j (j)}<pre>{line}</pre>{/each}
      </div>
    {/each}
  </div>
  <div class="prompt">
    <span>/</span>
    <input bind:this={field} bind:value={input} onkeydown={key} placeholder={t('console.placeholder')} spellcheck="false" disabled={running} />
  </div>
</section>

<style>
  .console {
    grid-area: console;
    display: flex;
    flex-direction: column;
    height: var(--console-h, 220px);
    border-top: 1px solid var(--line);
    background: var(--bar);
    font-size: 13px;
  }
  header {
    display: flex;
    gap: 6px;
    align-items: center;
    padding: 4px 8px;
    border-bottom: 1px solid var(--line);
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .small {
    padding: 1px 6px;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 12px;
  }
  .out {
    flex: 1;
    overflow: auto;
    padding: 4px 8px;
  }
  .entry {
    margin-bottom: 6px;
  }
  .cmd {
    color: var(--brand);
  }
  .cmd.fail {
    color: var(--error);
  }
  pre {
    margin: 0;
    white-space: pre-wrap;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .muted {
    color: var(--text-muted);
    margin-left: 6px;
  }
  .prompt {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-top: 1px solid var(--line);
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
  }
  .prompt input {
    flex: 1;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px 6px;
  }
</style>
