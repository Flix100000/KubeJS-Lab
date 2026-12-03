// Whether the rail shows names or only icons; kept per browser, like the panel sizes.

const KEY = 'kjslab.rail';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'icons';
  } catch {
    return false;
  }
}

export const rail = $state({ collapsed: read() });

export function setRailCollapsed(collapsed: boolean): void {
  rail.collapsed = collapsed;
  try {
    localStorage.setItem(KEY, collapsed ? 'icons' : 'open');
  } catch {
    // Private window: the choice lasts until the page closes.
  }
}
