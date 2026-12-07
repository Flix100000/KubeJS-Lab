// How forms show up. From the main menu (and everything outside the code editor) a form is a page
// of its own and saves straight away; from inside the code editor it stays a window over the code.

export interface FormModeState {
  current: 'page' | 'overlay';
  /** The start task shown as a page (`recipe`, `rule:blockBroken` …), or null. */
  task: string | null;
  /** Where the player came from, to go back there after cancelling. */
  from: string;
  /** A form of this task has been on screen (so its closing means: cancelled). */
  opened: boolean;
  /** The result is being saved; the form closing now is not a cancel. */
  saving: boolean;
  /** Something was typed or picked in the form (asks before leaving). */
  touched: boolean;
  /** The task file was made empty for this form (removed again on cancel). */
  created: string | null;
  /** Saved: the files written. */
  done: { paths: string[] } | null;
  /** "Add to list" was pressed: the result goes into the open file unsaved, to be saved with others later. */
  collect: boolean;
}

export const formMode = $state<FormModeState>({
  current: 'overlay',
  task: null,
  from: '#/start',
  opened: false,
  saving: false,
  touched: false,
  created: null,
  done: null,
  collect: false,
});

export function beginPageTask(task: string, from: string): void {
  Object.assign(formMode, { current: 'page', task, from, opened: false, saving: false, touched: false, created: null, done: null, collect: false });
}

export function endPageTask(): void {
  Object.assign(formMode, { current: 'overlay', task: null, opened: false, saving: false, touched: false, created: null, done: null, collect: false });
}

/**
 * Moves an element into another one (the page area), so a form rendered anywhere shows there. A form
 * may open a moment before its page area exists; then it waits for it. When the page area is built
 * anew (the route went elsewhere for a moment, e.g. "Leave this form?" → Cancel), the form moves
 * into the new one instead of staying in the old, detached area.
 */
export function portal(node: HTMLElement, target: string | null) {
  let frame = 0;
  let selector = target;
  const move = (tries = 120) => {
    cancelAnimationFrame(frame);
    if (!selector) return;
    const into = document.querySelector(selector);
    if (into) {
      if (node.parentElement !== into) into.appendChild(node);
    } else if (tries > 0) {
      frame = requestAnimationFrame(() => move(tries - 1));
    }
  };
  move();
  const watch = new MutationObserver(() => {
    if (!selector) return;
    const into = document.querySelector(selector);
    if (into && node.parentElement !== into) into.appendChild(node);
  });
  watch.observe(document.body, { childList: true, subtree: true });
  return {
    update: (next: string | null) => {
      selector = next;
      move();
    },
    destroy: () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      node.remove();
    },
  };
}

// Readable from the browser console while developing.
if (import.meta.env.DEV) (globalThis as Record<string, unknown>).__formMode = formMode;
