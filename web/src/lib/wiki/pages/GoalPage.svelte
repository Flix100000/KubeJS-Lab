<script lang="ts">
  // One "I want to …" page: how KubeJS does it in a few words, the forms that build it, and what
  // to read up on behind them.
  import { t } from '../../i18n.svelte';
  import { itemIcon } from '../../icons';
  import { taskHint, taskTitle } from '../../nav/tasks';
  import { existingRefs, GOALS, goalText, goalTitle, type PackContents, type WikiRef } from '../goals';
  import { wikiHref } from '../route.svelte';
  import { taskRunner } from '../TaskButton.svelte';

  interface Props {
    id: string;
    have: PackContents;
    /** The name a reference is shown with: a plain one where there is one. */
    refLabel: (ref: WikiRef) => string;
  }

  let { id, have, refLabel }: Props = $props();

  const goal = $derived(GOALS.find((g) => g.id === id));
  const refs = $derived(goal ? existingRefs(goal.refs, have) : []);
</script>

<div class="wiki-page goal">
  {#if goal}
    <h1>{goalTitle(goal.id)}</h1>
    <p class="lead">{goalText(goal.id)}</p>

    <ul class="tasks">
      {#each goal.tasks as task (task.id)}
        <li>
          <img class="px" src={itemIcon(task.icon)} alt="" onerror={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')} />
          <span class="text">
            <b>{taskTitle(task.id)}</b>
            {#if taskHint(task.id)}<small>{taskHint(task.id)}</small>{/if}
          </span>
          {#if taskRunner.start && taskRunner.canStart(task.id)}
            <button type="button" onclick={() => taskRunner.start?.(task.id)}>{t('wiki.goal.open')}</button>
          {/if}
        </li>
      {/each}
    </ul>

    {#if refs.length}
      <h2>{t('wiki.goal.behind')}</h2>
      <div class="refs">
        {#each refs as ref (ref.kind + ref.id)}
          <a class="pill" href={wikiHref(ref.kind, ref.id)}>{refLabel(ref)}</a>
        {/each}
      </div>
    {/if}
  {:else}
    <p class="muted">{t('wiki.notFound', { id })}</p>
  {/if}
</div>

<style>
  .goal {
    max-width: 900px;
  }
  .lead {
    font-size: 15px;
    margin: 6px 0 16px;
    max-width: 70ch;
  }
  .tasks {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--line);
  }
  .tasks li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 14px;
    background: var(--surface);
  }
  .tasks li + li {
    border-top: 1px solid var(--line);
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }
  .text small {
    color: var(--text-muted);
    font-size: 13px;
  }
  .tasks button {
    flex: none;
  }
  .px {
    width: 28px;
    height: 28px;
    image-rendering: pixelated;
    flex: none;
  }
  .refs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .pill {
    padding: 4px 10px;
    background: var(--surface);
    border: 1px solid var(--line);
    color: var(--text);
    font-size: 13.5px;
    text-decoration: none;
  }
  .pill:hover {
    background: var(--surface-2);
  }
  .muted {
    color: var(--text-muted);
  }
</style>
