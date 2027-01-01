<script lang="ts">
  import { t } from '../i18n.svelte';
  import MenuRow from '../ui/MenuRow.svelte';
  import PageHeader from '../ui/PageHeader.svelte';
  import { pageText, pageTitle, startGroups, taskHint, taskTitle, type StartTask } from './tasks';

  interface Props {
    canWrite: (path: string) => boolean;
    onstart: (task: string) => void;
  }

  let { canWrite, onstart }: Props = $props();

  let filter = $state('');
  const words = $derived(filter.toLowerCase().split(/\s+/).filter(Boolean));
  const matches = (task: StartTask) => {
    const text = `${taskTitle(task.id)} ${taskHint(task.id)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  };
  const groups = $derived(startGroups().map((g) => ({ ...g, tasks: g.tasks.filter(matches) })).filter((g) => g.tasks.length));
  const allowed = (task: StartTask) => task.writes === null || canWrite(task.writes);
</script>

<div class="build">
  <PageHeader icon="minecraft:emerald" title={pageTitle('build')} text={pageText('build')} />
  <!-- svelte-ignore a11y_autofocus -->
  <input class="filter" bind:value={filter} placeholder={t('start.search')} spellcheck="false" autofocus aria-label={t('start.search')} />

  {#each groups as group, g (group.id)}
    <section>
      <div class="group-label">{t(`start.group.${group.id}` as 'start.group.objects')}</div>
      <div class="grid">
        {#each group.tasks as task, i (task.id)}
          <MenuRow
            icon={task.icon}
            title={taskTitle(task.id)}
            text={taskHint(task.id)}
            disabled={!allowed(task)}
            reason={t('start.noPermission')}
            index={Math.min(g * 2 + i, 14)}
            onclick={() => onstart(task.id)}
          />
        {/each}
      </div>
    </section>
  {/each}
  {#if groups.length === 0}<p class="nothing">{t('start.nothing')}</p>{/if}
</div>

<style>
  .build {
    max-width: 1180px;
    margin: 0 auto;
    padding: 26px 28px 48px;
    height: 100%;
    box-sizing: border-box;
    overflow: auto;
  }

  .filter {
    width: min(460px, 100%);
    box-sizing: border-box;
    padding: 9px 12px !important;
    margin-bottom: 6px;
  }

  section {
    margin-top: 26px;
  }

  .group-label {
    margin-bottom: 8px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
    gap: 8px;
  }

  .nothing {
    color: var(--text-muted);
  }
</style>
