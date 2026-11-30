<script lang="ts">
  // The event object as a beginner needs it: what a script can read from it (`event.player`) and
  // what it can do with it (`event.cancel()`), with inherited members and readable names. The full
  // Java view stays one click away.
  import { hasKey, t } from '../i18n.svelte';
  import ClassMembers from './ClassMembers.svelte';
  import { methodsOf, type ClassEntry, type MethodEntry } from './data';
  import TypeRef from './TypeRef.svelte';

  interface Props {
    entry: ClassEntry;
  }

  let { entry }: Props = $props();

  /** Calls that do something although they take no value. */
  const ACTIONS = new Set(['cancel', 'success', 'exit']);
  /** Plumbing scripts almost never need: only in the full view. */
  const PLUMBING = new Set(['defaultExitValue', 'afterPosted', 'getRegistries', 'mapExitValue', 'getHitResult']);

  interface Member {
    /** What the script writes: `player` or `addItem(item)`. */
    code: string;
    name: string;
    readable?: string;
    returns?: string;
    info?: string;
  }

  let read = $state<Member[]>([]);
  let act = $state<Member[]>([]);
  let showAll = $state(false);

  const text = (key: string) => (hasKey(key) ? t(key) : undefined);

  $effect(() => {
    methodsOf(entry.name, false).then(({ methods }) => {
      const reads: Member[] = [];
      const acts: Member[] = [];
      for (const [name, overloads] of methods) {
        if (PLUMBING.has(name)) continue;
        const first: MethodEntry = overloads.reduce((a, b) => (b.params.length < a.params.length ? b : a));
        const info = overloads.find((m) => m.info)?.info;
        if (!ACTIONS.has(name) && first.params.length === 0 && first.returns !== 'void') {
          const shown = first.property ?? `${name}()`;
          reads.push({ code: shown, name, readable: text(`wiki.member.${first.property ?? name}`), returns: first.returns, info });
        } else {
          const params = first.params.map((p, i) => p.name ?? `arg${i}`).join(', ');
          acts.push({ code: `${name}(${params})`, name, readable: text(`wiki.action.${name}`), info });
        }
      }
      // Members with a readable name first: those are the ones people look for.
      const order = (a: Member, b: Member) => Number(!a.readable) - Number(!b.readable) || a.code.localeCompare(b.code);
      read = reads.sort(order);
      act = acts.sort(order);
    });
  });
</script>

<h2>{t('wiki.canRead')}</h2>
{#if read.length === 0}
  <p class="muted">{t('wiki.nothing')}</p>
{:else}
  <ul class="members">
    {#each read as m (m.name)}
      <li>
        <code><span class="obj">event.</span><span class="prop">{m.code}</span></code>
        {#if m.returns}<span class="type"><TypeRef type={m.returns} /></span>{/if}
        {#if m.readable}<div class="readable">{m.readable}</div>{/if}
        {#if m.info}<div class="muted">{m.info}</div>{/if}
      </li>
    {/each}
  </ul>
{/if}

<h2>{t('wiki.canDo')}</h2>
{#if act.length === 0}
  <p class="muted">{t('wiki.nothing')}</p>
{:else}
  <ul class="members">
    {#each act as m (m.name)}
      <li>
        <code><span class="obj">event.</span><span class="call">{m.code}</span></code>
        {#if m.readable}<div class="readable">{m.readable}</div>{/if}
        {#if m.info}<div class="muted">{m.info}</div>{/if}
      </li>
    {/each}
  </ul>
{/if}

<p>
  <button type="button" class="quiet small" aria-expanded={showAll} onclick={() => (showAll = !showAll)}>
    {showAll ? t('wiki.hideJava') : t('wiki.showJava')}
  </button>
</p>
{#if showAll}
  <ClassMembers {entry} only="instance" />
{/if}

<style>
  .members {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .members li {
    padding: 5px 0;
    border-bottom: 1px solid var(--line);
  }
  code {
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    font-size: 14px;
  }
  .obj {
    color: var(--text-muted);
  }
  .prop {
    color: var(--text);
  }
  .call {
    color: var(--code-function);
  }
  .type {
    margin-left: 8px;
    font-size: 13px;
  }
  .readable {
    margin-top: 2px;
  }
  .muted {
    color: var(--text-muted);
    font-size: 13px;
  }
</style>
