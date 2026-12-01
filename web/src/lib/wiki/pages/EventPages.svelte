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
  import Breadcrumb from '../Breadcrumb.svelte';
  import { eventTitle, groupTitle } from '../names';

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
    <Breadcrumb items={[{ label: t('wiki.events') }]} />
    <h1>{groupTitle(group.name)}</h1>
    <p class="subtitle">
      {#if groupTitle(group.name) !== group.name}<code>{group.name}</code> · {/if}{t('wiki.kind.group')}{#if group.mod} · <a href={wikiHref('addon', group.mod)}>{group.mod}</a>{/if}
    </p>
    <table>
      <thead><tr><th>{t('wiki.event')}</th><th>{t('wiki.whatItDoes')}</th><th>{t('wiki.scripts')}</th><th>{t('wiki.target')}</th></tr></thead>
      <tbody>
        {#each group.events.filter((e) => visible(e.scriptTypes)) as e (e.name)}
          {@const title = eventTitle(group.name, e.name)}
          <tr>
            <td>
              <a href={wikiHref('event', `${group.name}.${e.name}`)}>{#if title}{title}{:else}<code>{group.name}.{e.name}</code>{/if}</a>
              {#if title}<div class="tech"><code>{e.name}</code></div>{/if}
            </td>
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
    {@const title = eventTitle(group.name, event.name)}
    <Breadcrumb items={[{ label: t('wiki.events') }, { label: groupTitle(group.name), href: wikiHref('group', group.name) }]} />
    <h1>{#if title}{title}{:else}<code>{group.name}.{event.name}</code>{/if}</h1>
    <p class="subtitle">
      {#each event.scriptTypes as type (type)}<a class="badge {type}" href={wikiHref('basics', type)} title={t('wiki.badgeHint')}>{type}</a>{/each}
      {#if title}<code class="tech-name">{group.name}.{event.name}</code> · {/if}{t('wiki.inFolders', { folders: event.scriptTypes.map((type) => `${type}_scripts`).join(', ') })}
      {#if event.mod} · <a href={wikiHref('addon', event.mod)}>{event.mod}</a>{/if}
    </p>

    {#if eventDescription(group.name, event.name)}
      <p class="lead">{eventDescription(group.name, event.name)}</p>
    {/if}

    <dl class="facts">
      <dt>{t('wiki.fact.cancel')}</dt>
      <dd>{event.hasResult ? t('wiki.yes') : t('wiki.no')}</dd>
      <dt>{t('wiki.fact.target')}</dt>
      <dd>
        {#if event.target}
          {event.targetRequired ? t('wiki.fact.targetRequired', { kind: targetText(event.target) }) : t('wiki.fact.targetOptional', { kind: targetText(event.target) })}
        {:else}
          {t('wiki.no')}
        {/if}
      </dd>
    </dl>

    <TaskButton task={eventTask(`${group.name}.${event.name}`)} />

    <h2>{t('wiki.example')}</h2>
    <CodeExample code={eventExample(group.name, event)} />
    {#if eventTargetExample(group.name, event)}
      <p class="muted">{t('wiki.optionalTarget', { kind: targetText(event.target ?? '') })}</p>
      <CodeExample code={eventTargetExample(group.name, event) ?? ''} />
    {/if}

    {#if eventClass}
      <h2 class="object">{t('wiki.eventScript')}</h2>
      {#if event.eventClass}<p class="muted">{t('wiki.eventObject')} <TypeRef type={event.eventClass} /></p>{/if}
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
    max-width: 70ch;
  }
  .what {
    font-size: 13px;
  }
  .tech {
    color: var(--text-faint);
    font-size: 12px;
  }
  .tech-name {
    color: var(--text-faint);
  }
  .facts {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 16px;
    margin: 0 0 12px;
    font-size: 14px;
  }
  .facts dt {
    color: var(--text-muted);
  }
  .facts dd {
    margin: 0;
  }
</style>
