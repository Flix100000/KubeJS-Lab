// After a form's "+ add" button adds a row, the first field of that row gets the focus, so the
// user can type right away. One listener for every form: it compares the fields around the
// button before and after the click.

const FIELDS = 'input:not([type="checkbox"]), select, textarea';

export function installFocusNewRow(): () => void {
  const listener = (event: MouseEvent) => {
    const button = (event.target as Element | null)?.closest?.('button.add');
    const list = button?.parentElement;
    if (!button || !list) return;
    const before = new Set(list.querySelectorAll(FIELDS));
    // The row is rendered after the click handler ran (Svelte flushes in a microtask); wait for that.
    setTimeout(() => {
      const added = [...list.querySelectorAll<HTMLElement>(FIELDS)].find((field) => !before.has(field));
      added?.focus();
    });
  };
  // Capture: the fields are counted before the button's own handler adds the row.
  document.addEventListener('click', listener, true);
  return () => document.removeEventListener('click', listener, true);
}
