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
});

export function beginPageTask(task: string, from: string): void {
  Object.assign(formMode, { current: 'page', task, from, opened: false, saving: false, touched: false, created: null, done: null });
}

export function endPageTask(): void {
  Object.assign(formMode, { current: 'overlay', task: null, opened: false, saving: false, touched: false, created: null, done: null });
}

/** Moves an element into another one (the page area), so a form rendered anywhere shows there. */
export function portal(node: HTMLElement, target: string | null) {
  const move = (selector: string | null) => {
    const into = selector ? document.querySelector(selector) : null;
    if (into && node.parentElement !== into) into.appendChild(node);
  };
  move(target);
  return {
    update: move,
    destroy: () => node.remove(),
  };
}
