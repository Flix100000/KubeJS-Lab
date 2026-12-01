<script lang="ts">
  import { t } from '../../i18n.svelte';
  import CodeExample from '../CodeExample.svelte';
  import type { RecipeNamespace } from '../data';
  import { recipeExamples, recipeSignatures } from '../examples';
  import { wikiHref } from '../route.svelte';
  import PackRecipes from '../PackRecipes.svelte';
  import TaskButton from '../TaskButton.svelte';
  import { recipeTask } from '../tasks';
  import TypeRef from '../TypeRef.svelte';
  import Breadcrumb from '../Breadcrumb.svelte';
  import { prettyId } from '../names';

  interface Props {
    kind: 'namespace' | 'recipe';
    id: string;
    namespaces: RecipeNamespace[];
    canEdit: boolean;
    onedit: (id: string, mode: 'override' | 'copy') => void;
  }

  let { kind, id, namespaces, canEdit, onedit }: Props = $props();

  const ns = $derived(namespaces.find((n) => n.name === (kind === 'namespace' ? id : id.split(':')[0])));
  const type = $derived(kind === 'recipe' ? ns?.types.find((r) => r.id === id) : undefined);
  const example = $derived(type ? `ServerEvents.recipes(event => {\n  ${recipeExamples(type).join('\n  ')}\n})` : '');
  /** Setters from the values plus the schema's own functions, each once. */
  const builders = $derived(type ? [...new Set([...type.keys.filter((k) => !k.excluded).flatMap((k) => k.functions ?? []), ...type.functions])] : []);
</script>

<div class="wiki-page">
  {#if kind === 'namespace' && ns}
    <Breadcrumb items={[{ label: t('wiki.recipeTypes') }]} />
    <h1>{ns.name}</h1>
    <p class="subtitle">{t('wiki.recipeNamespace')} · <a href={wikiHref('addon', ns.name)}>{t('wiki.kind.addon')}</a></p>
    <table>
      <thead><tr><th>{t('wiki.recipeType')}</th><th>{t('wiki.call')}</th></tr></thead>
      <tbody>
        {#each ns.types as r (r.id)}
          <tr>
            <td><a href={wikiHref('recipe', r.id)}>{prettyId(r.id)}</a> <code class="muted">{r.id}</code></td>
            <td><code class="muted">{recipeSignatures(r)[0] ?? ''}</code></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else if kind === 'recipe' && type}
    <Breadcrumb items={[{ label: t('wiki.recipeTypes') }, { label: type.id.split(':')[0], href: wikiHref('namespace', type.id.split(':')[0]) }]} />
    <h1>{prettyId(type.id)}</h1>
    <p class="subtitle">
      <code>{type.id}</code> · {t('wiki.recipeType')} · <a class="badge server" href={wikiHref('basics', 'server')} title={t('wiki.badgeHint')}>server</a>
      {#if type.parent} · {t('wiki.basedOn')} <a href={wikiHref('recipe', type.parent)}>{type.parent}</a>{/if}
    </p>

    <TaskButton task={recipeTask(type.id)} />
    <PackRecipes type={type.id} {canEdit} {onedit} />

    <h2>{t('wiki.inCode')}</h2>
    <CodeExample code={example} />

    <h2>{t('wiki.callForms')}</h2>
    <ul class="forms">
      {#each recipeSignatures(type) as form (form)}
        <li><code>{form}</code></li>
      {/each}
    </ul>

    <h2>{t('wiki.values')}</h2>
    <table>
      <thead><tr><th>{t('wiki.name')}</th><th>{t('wiki.component')}</th><th>{t('wiki.accepts')}</th><th>{t('wiki.default')}</th></tr></thead>
      <tbody>
        {#each type.keys.filter((key) => !key.excluded) as key (key.names[0])}
          <tr>
            <td>
              <code>{key.names[0]}</code>
              {#if key.role !== 'other'}<span class="badge {key.role}">{t(`wiki.role.${key.role}` as const)}</span>{/if}
              {#if key.names.length > 1}<div class="muted">{t('wiki.alsoCalled', { names: key.names.slice(1).join(', ') })}</div>{/if}
            </td>
            <td><code>{key.component}</code></td>
            <td>{#if key.type}<TypeRef type={key.type} />{/if}</td>
            <td class="muted">{key.optional ? (key.defaultValue ?? t('wiki.optional')) : t('wiki.required')}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    {#if builders.length > 0}
      <h2>{t('wiki.builderFunctions')}</h2>
      <p class="muted">{t('wiki.builderHint', { example: `${recipeExamples(type)[0]}.${builders[0]}(…)` })}</p>
      <p>{#each builders as fn, i (fn)}{#if i > 0}{', '}{/if}<code>.{fn}()</code>{/each}</p>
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
  .forms {
    margin: 0;
    padding-left: 18px;
  }
</style>
