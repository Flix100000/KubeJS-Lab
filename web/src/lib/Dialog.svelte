<script lang="ts" module>
  export interface DialogRequest {
    title: string;
    message?: string;
    /** Present = the dialog asks for a name, prefilled with this value. */
    value?: string;
    confirmLabel: string;
    cancelLabel: string;
    danger?: boolean;
    /** An extra choice under the name, e.g. a template for a new file. */
    choices?: { value: string; label: string }[];
    choiceLabel?: string;
    choice?: string;
    /** Gets the chosen value right before resolve, on confirm only. */
    onchoice?: (value: string) => void;
    resolve: (result: string | null) => void;
  }
</script>

<script lang="ts">
  interface Props {
    request: DialogRequest;
  }

  let { request }: Props = $props();
  // The app mounts a fresh dialog per request, so the starting value is read once on purpose.
  // svelte-ignore state_referenced_locally
  let value = $state(request.value ?? '');
  // svelte-ignore state_referenced_locally
  let choice = $state(request.choice ?? request.choices?.[0]?.value ?? '');
  let input: HTMLInputElement | undefined = $state();
  let select: HTMLSelectElement | undefined = $state();
  let ok: HTMLButtonElement | undefined = $state();

  // Without a text field the choice (or the confirm button) takes the focus, so Enter answers the
  // dialog instead of pressing the button that opened it again. After the click that opened it.
  $effect(() => {
    if (input) return;
    const target = select ?? ok;
    if (!target) return;
    const timer = setTimeout(() => target.focus());
    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (!input) return;
    input.focus();
    // Select the name without its extension, the part people usually want to change.
    const dot = value.lastIndexOf('.');
    input.setSelectionRange(0, dot > 0 ? dot : value.length);
  });

  const asksForValue = $derived(request.value !== undefined);
  const confirm = () => {
    if (asksForValue && value.trim() === '') return;
    if (request.choices) request.onchoice?.(choice);
    request.resolve(asksForValue ? value.trim() : '');
  };
  const cancel = () => request.resolve(null);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel} onkeydown={(event) => event.key === 'Escape' && cancel()}>
  <div
    class="dialog"
    role="dialog"
    tabindex="-1"
    aria-modal="true"
    aria-label={request.title}
    onmousedown={(event) => event.stopPropagation()}
  >
    <form
      onsubmit={(event) => {
        event.preventDefault();
        confirm();
      }}
    >
      <h2>{request.title}</h2>
      {#if request.message}<p>{request.message}</p>{/if}
      {#if asksForValue}
        <input bind:this={input} bind:value spellcheck="false" autocomplete="off" />
      {/if}
      {#if request.choices && request.choices.length > 1}
        <label class="choice">
          {request.choiceLabel}
          <!-- Enter on a select does not submit its form by itself. -->
          <select
            bind:this={select}
            bind:value={choice}
            onkeydown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                confirm();
              }
            }}
          >
            {#each request.choices as option (option.value)}<option value={option.value}>{option.label}</option>{/each}
          </select>
        </label>
      {/if}
      <div class="buttons">
        <button type="button" class="quiet" onclick={cancel}>{request.cancelLabel}</button>
        <!-- svelte-ignore a11y_autofocus -->
        <button type="submit" bind:this={ok} class:danger={request.danger}>{request.confirmLabel}</button>
      </div>
    </form>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(8, 6, 12, 0.62);
    display: grid;
    place-items: start center;
    padding-top: 15vh;
    /* A question always sits on top, also over the texture editor and the change preview. */
    z-index: 50;
  }
  .dialog {
    width: min(420px, calc(100vw - 32px));
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 16px;
    box-shadow:
      0 -3px 0 var(--brand-strong),
      var(--shadow-pop);
  }
  h2 {
    margin: 0 0 8px;
    font-size: 15px;
    font-weight: 600;
  }
  p {
    margin: 0 0 12px;
    color: var(--text-muted);
    word-break: break-word;
  }
  input {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 6px 8px;
    margin-bottom: 12px;
  }
  input:focus {
    outline: 1px solid var(--brand);
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
    color: var(--text-muted);
  }
  .choice select {
    flex: 1;
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 4px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .danger {
    background: var(--danger);
  }
  .danger:hover {
    background: var(--danger-hover);
  }
</style>
