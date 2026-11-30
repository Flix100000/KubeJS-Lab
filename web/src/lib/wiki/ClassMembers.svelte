<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { ClassEntry, MethodEntry } from './data';
  import TypeRef from './TypeRef.svelte';

  interface Props {
    entry: ClassEntry;
    /** For bindings that are a class: scripts reach only its static members through the name. */
    only?: 'static' | 'instance';
  }

  let { entry, only }: Props = $props();

  const keep = (isStatic: boolean) => only === undefined || (only === 'static') === isStatic;
  const fields = $derived(entry.fields.filter((f) => keep(f.isStatic)));
  const methods = $derived(entry.methods.filter((m) => keep(m.isStatic)));
  const constructors = $derived(only === 'instance' ? [] : entry.constructors);

  /** Overloads side by side: one heading per name. */
  const grouped = $derived.by(() => {
    const map = new Map<string, MethodEntry[]>();
    for (const method of methods) {
      const list = map.get(method.name) ?? [];
      list.push(method);
      map.set(method.name, list);
    }
    return [...map.entries()];
  });

  const paramName = (name: string | undefined, i: number) => name ?? `arg${i}`;
</script>

{#snippet signature(method: MethodEntry, name: string)}
  <code class="sig"
    >{#if method.isStatic}<span class="mod">static</span>{/if}<span class="name">{name}</span>({#each method.params as param, i (i)}{#if i > 0}{', '}{/if}<TypeRef type={method.varargs && i === method.params.length - 1 ? param.type.replace(/\[\]$/, '...') : param.type} />
      <span class="param">{paramName(param.name, i)}</span>{/each}){#if name !== 'new'}: <TypeRef type={method.returns} />{/if}</code
  >
{/snippet}

{#if entry.enumConstants.length > 0}
  <h2>{t('wiki.constants')}</h2>
  <p class="constants">{#each entry.enumConstants as constant, i (constant)}{#if i > 0}{', '}{/if}<code>{constant}</code>{/each}</p>
{/if}

{#if constructors.length > 0}
  <h2>{t('wiki.constructors')}</h2>
  <ul class="members">
    {#each constructors as constructor, i (i)}
      <li>{@render signature(constructor, 'new')}</li>
    {/each}
  </ul>
{/if}

{#if fields.length > 0}
  <h2>{t('wiki.fields')}</h2>
  <ul class="members">
    {#each fields as field (field.name)}
      <li>
        <code class="sig"
          >{#if field.isStatic}<span class="mod">static</span>{/if}{#if field.isFinal}<span class="mod">final</span>{/if}<span class="name"
            >{field.name}</span
          >: <TypeRef type={field.type} /></code
        >
      </li>
    {/each}
  </ul>
{/if}

{#if grouped.length > 0}
  <h2>{t('wiki.methods')} <span class="muted">{methods.length}</span></h2>
  <ul class="members">
    {#each grouped as [name, overloads] (name)}
      <li id={`m-${name}`}>
        {#each overloads as method, i (i)}
          <div>{@render signature(method, name)}</div>
        {/each}
        {#if overloads.find((m) => m.info)}
          <div class="info">{overloads.find((m) => m.info)?.info}</div>
        {/if}
        {#if overloads[0].property}
          <div class="hint">{t('wiki.property', { name: overloads[0].property })}</div>
        {/if}
      </li>
    {/each}
  </ul>
{:else if !entry.error && constructors.length === 0 && fields.length === 0}
  <p class="muted">{t('wiki.noMembers')}</p>
{/if}

<style>
  .members {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .members li {
    padding: 4px 0;
    border-bottom: 1px solid var(--line);
  }
  .sig {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 13px;
  }
  .name {
    color: var(--code-function);
  }
  .mod {
    color: var(--code-keyword);
    /* Svelte drops a trailing space inside the span, so the gap comes from here. */
    margin-right: 1ch;
  }
  .param {
    color: var(--text);
  }
  .hint,
  .muted {
    color: var(--text-muted);
    font-size: 12px;
  }
  .info {
    font-size: 12px;
    margin-top: 2px;
  }
  .constants code {
    font-size: 12px;
  }
</style>
