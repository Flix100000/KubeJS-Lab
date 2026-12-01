<script lang="ts">
  import { t } from '../../i18n.svelte';
  import ClassMembers from '../ClassMembers.svelte';
  import { loadClass, loadPackage, shortName, type ClassEntry, type ClassIndex } from '../data';
  import { wikiHref } from '../route.svelte';
  import TypeRef from '../TypeRef.svelte';
  import Breadcrumb from '../Breadcrumb.svelte';

  interface Props {
    kind: 'binding' | 'class' | 'package';
    id: string;
    classIndex: ClassIndex | null;
  }

  let { kind, id, classIndex }: Props = $props();

  /** Java classes › the class's package (bindings have none of their own). */
  const crumbs = $derived.by(() => {
    const items: { label: string; href?: string }[] = [{ label: t('wiki.nav.java') }];
    if (kind === 'class' && id.includes('.')) {
      const pkg = id.slice(0, id.lastIndexOf('.'));
      items.push({ label: pkg, href: wikiHref('package', pkg) });
    }
    return items;
  });

  const binding = $derived(kind === 'binding' ? classIndex?.bindings.find((b) => b.name === id) : undefined);
  const className = $derived(kind === 'class' ? id : binding && binding.kind !== 'value' ? binding.type : undefined);

  let entry = $state<ClassEntry | null | undefined>(undefined);
  $effect(() => {
    const name = className;
    if (!name) return;
    loadClass(name)
      .then((found) => (entry = found ?? null))
      .catch(() => (entry = null));
  });

  let packageClasses = $state<ClassEntry[] | null>(null);
  $effect(() => {
    if (kind !== 'package') return;
    loadPackage(id)
      .then((classes) => (packageClasses = classes))
      .catch(() => (packageClasses = []));
  });
</script>

<div class="wiki-page">
  <Breadcrumb items={crumbs} />
  {#if kind === 'binding'}
    {#if binding}
      <h1><code>{binding.name}</code></h1>
      <p class="subtitle">
        {#each binding.scriptTypes as type (type)}<a class="badge {type}" href={wikiHref('basics', type)} title={t('wiki.badgeHint')}>{type}</a>{/each}
        {t(`wiki.bindingKind.${binding.kind}` as const)}
        {#if binding.type} · <TypeRef type={binding.type} />{/if}
      </p>
      {#if binding.kind === 'class'}
        <p>{t('wiki.bindingClassHint', { name: binding.name })}</p>
      {/if}
      {#if entry}
        <ClassMembers {entry} only={binding.kind === 'class' ? 'static' : undefined} />
      {:else if entry === null}
        <p class="muted">{t('wiki.classMissing')}</p>
      {/if}
    {:else if classIndex}
      <p class="muted">{t('wiki.notFound', { id })}</p>
    {/if}
  {:else if kind === 'class'}
    <h1><code>{shortName(id)}</code></h1>
    {#if entry}
      <p class="subtitle">
        {t(`wiki.classKind.${entry.kind}` as const)}{entry.isAbstract && entry.kind === 'class' ? ` (${t('wiki.abstract')})` : ''}
        · <a href={wikiHref('package', entry.packageName)}>{entry.packageName}</a>
        {#if entry.mod} · <a href={wikiHref('addon', entry.mod)}>{entry.mod}</a>{/if}
      </p>
      {#if entry.superclass || entry.interfaces.length > 0}
        <p>
          {#if entry.superclass}{t('wiki.extends')} <TypeRef type={entry.superclass} />{/if}
          {#if entry.interfaces.length > 0}
            {entry.kind === 'interface' ? t('wiki.extends') : t('wiki.implements')}
            {#each entry.interfaces as face, i (face)}{#if i > 0}{', '}{/if}<TypeRef type={face} />{/each}
          {/if}
        </p>
      {/if}
      {#if entry.error}
        <p class="muted">{t('wiki.classError', { error: entry.error })}</p>
      {/if}
      <ClassMembers {entry} />
    {:else if entry === null}
      <p class="muted">{t('wiki.classMissing')}</p>
    {/if}
  {:else}
    <h1>{id}</h1>
    <p class="subtitle">{t('wiki.package')}</p>
    {#if packageClasses}
      <table>
        <tbody>
          {#each packageClasses as c (c.name)}
            <tr>
              <td><a href={wikiHref('class', c.name)}><code>{shortName(c.name)}</code></a></td>
              <td class="muted">{t(`wiki.classKind.${c.kind}` as const)}</td>
              <td class="muted">{c.methods.length} {t('wiki.methods')}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
</div>

<style>
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
</style>
