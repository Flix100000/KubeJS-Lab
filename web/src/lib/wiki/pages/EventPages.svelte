<script lang="ts">
  import { t } from '../../i18n.svelte';
  import CodeExample from '../CodeExample.svelte';
  import EventObject from '../EventObject.svelte';
  import TaskButton from '../TaskButton.svelte';
  import { eventTask } from '../tasks';
  import { loadClass, shortName, type ClassEntry, type EventGroup } from '../data';
  import { eventDescription, eventExample, eventTargetExample, targetKind } from '../examples';
  import { visible } from '../filter.svelte';
  import { wikiHref } from '../route.svelte';
  import TypeRef from '../TypeRef.svelte';

  interface Props {
    kind: 'group' | 'event';
    id: string;
    groups: EventGroup[];
  }

  let { kind, id, groups }: Props = $props();

  const groupName = $derived(kind === 'group' ? id : id.slice(0, id.lastIndexOf('.')));
  const group = $derived(groups.find((g) => g.name === groupName));
  const event = $derived(kind === 'event' ? group?.events.find((e) => `${groupName}.${e.name}` === id) : undefined);

  let eventClass = $state<ClassEntry | null | undefined>(undefined);
  $effect(() => {
    const name = event?.eventClass;
    if (!name) return;
    loadClass(name)
      .then((entry) => (eventClass = entry ?? null))
      .catch(() => (eventClass = null));
  });

  const targetText = (target: string) => t(`wiki.target.${targetKind(target)}` as const);
</script>

<div class="wiki-page">
  {#if kind === 'group' && group}
    <h1>{group.name}</h1>
    <p class="subtitle">
      {t('wiki.kind.group')}{#if group.mod} · <a href={wikiHref('addon', group.mod)}>{group.mod}</a>{/if}
    </p>
    <table>
      <thead><tr><th>{t('wiki.event')}</th><th>{t('wiki.whatItDoes')}</th><th>{t('wiki.scripts')}</th><th>{t('wiki.target')}</th></tr></thead>
      <tbody>
        {#each group.events.filter((e) => visible(e.scriptTypes)) as e (e.name)}
          <tr>
            <td><a href={wikiHref('event', `${group.name}.${e.name}`)}><code>{group.name}.{e.name}</code></a></td>
            <td class="what">{eventDescription(group.name, e.name) ?? ''}</td>
            <td>{#each e.scriptTypes as type (type)}<a class="badge {type}" href={wikiHref('basics', type)} title={t('wiki.badgeHint')}>{type}</a>{/each}</td>
            <td class="muted">
              {#if e.target}{targetText(e.target)}{e.targetRequired ? '' : ` (${t('wiki.optional')})`}{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else if kind === 'event' && group && event}
    <h1><code>{group.name}.{event.name}</code></h1>
    <p class="subtitle">
      {#each event.scriptTypes as type (type)}<a class="badge {type}" href={wikiHref('basics', type)} title={t('wiki.badgeHint')}>{type}</a>{/each}
      {t('wiki.inFolders', { folders: event.scriptTypes.map((type) => `${type}_scripts`).join(', ') })}
      {#if event.mod} · <a href={wikiHref('addon', event.mod)}>{event.mod}</a>{/if}
    </p>

    {#if eventDescription(group.name, event.name)}
      <p class="lead">{eventDescription(group.name, event.name)}</p>
    {/if}
    <TaskButton task={eventTask(`${group.name}.${event.name}`)} />
    <CodeExample code={eventExample(group.name, event)} />
    {#if eventTargetExample(group.name, event)}
      <p class="muted">{t('wiki.optionalTarget', { kind: targetText(event.target ?? '') })}</p>
      <CodeExample code={eventTargetExample(group.name, event) ?? ''} />
    {/if}

    <table class="facts">
      <tbody>
        {#if event.target}
          <tr>
            <th>{t('wiki.target')}</th>
            <td>{targetText(event.target)} · <TypeRef type={event.target} />{event.targetRequired ? '' : ` (${t('wiki.optional')})`}</td>
          </tr>
        {/if}
        <tr><th>{t('wiki.cancellable')}</th><td>{event.hasResult ? t('wiki.yes') : t('wiki.no')}</td></tr>
        {#if event.eventClass}
          <tr><th>{t('wiki.eventObject')}</th><td><TypeRef type={event.eventClass} /></td></tr>
        {/if}
      </tbody>
    </table>

    {#if eventClass}
      <h2 class="object">{t('wiki.eventMembers', { name: shortName(eventClass.name) })}</h2>
      <EventObject entry={eventClass} />
    {:else if event.eventClass && eventClass === null}
      <p class="muted">{t('wiki.classMissing')}</p>
    {/if}
  {:else}
    <p class="muted">{t('wiki.notFound', { id })}</p>
  {/if}
</div>

<style>
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
  .lead {
    font-size: 15px;
    margin: 8px 0 12px;
  }
  .what {
    font-size: 13px;
  }
  .facts {
    width: auto;
    margin-top: 12px;
  }
  .facts th {
    padding-right: 24px;
  }
</style>
