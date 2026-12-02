// The header comments KubeJS reads from every script (`// priority: 10`, `// requires: create`,
// `// ignored: true`, `// packmode: hard`), read the way KubeJS' own `ScriptFile` reads them: any
// line that starts with `//` and holds `name`, an optional `:` or `=` and one word.

export interface Header {
  name: string;
  value: string;
  /** Where the whole comment line (without the indent) starts and ends in the text. */
  start: number;
  end: number;
}

export type HeaderIssue =
  | { kind: 'priority'; header: Header }
  | { kind: 'ignored'; header: Header }
  | { kind: 'requires'; header: Header; mod: string }
  | { kind: 'misspelled'; header: Header; suggestion: string };

const PROPERTY = /^(\w+)\s*[:=]?\s*(-?\w+)$/;

/** The names KubeJS looks for. `ignore` works like `ignored`. */
export const HEADER_NAMES = ['priority', 'ignored', 'ignore', 'requires', 'packmode'] as const;

/** Every comment line KubeJS would take for a header, in file order. */
export function readHeaders(text: string): Header[] {
  const out: Header[] = [];
  let offset = 0;
  for (const raw of text.split('\n')) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('//')) {
      const m = trimmed.slice(2).trim().match(PROPERTY);
      if (m) {
        const start = offset + raw.indexOf('//');
        out.push({ name: m[1], value: m[2], start, end: start + trimmed.replace(/\r$/, '').length });
      }
    }
    offset += raw.length + 1;
  }
  return out;
}

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
}

/**
 * What is wrong with the headers of one script. `mods` are the installed mod ids; `null` when the
 * list is unknown (then no `requires` is judged).
 */
export function headerIssues(text: string, mods: ReadonlySet<string> | null): HeaderIssue[] {
  const out: HeaderIssue[] = [];
  for (const header of readHeaders(text)) {
    const name = header.name;
    if (name === 'priority') {
      // KubeJS reads it with Integer.parseInt: anything else makes the whole file fail to load.
      if (!/^-?\d+$/.test(header.value)) out.push({ kind: 'priority', header });
    } else if (name === 'ignored' || name === 'ignore') {
      // Only the exact word `true` counts; `True` or `yes` silently do nothing.
      if (header.value !== 'true' && header.value.toLowerCase() === 'true') out.push({ kind: 'ignored', header });
    } else if (name === 'requires') {
      if (mods && header.value !== 'client' && !mods.has(header.value)) out.push({ kind: 'requires', header, mod: header.value });
    } else if (name !== 'packmode') {
      // A near miss of a real name, with a value that fits it: `priorty: 5`, `require: create`.
      const numeric = /^-?\d+$/.test(header.value);
      const near = HEADER_NAMES.find((known) => distance(name.toLowerCase(), known) <= 2 && name.length >= 5 && (known === 'priority' ? numeric : !numeric));
      if (near && !HEADER_NAMES.includes(name as (typeof HEADER_NAMES)[number])) {
        out.push({ kind: 'misspelled', header, suggestion: near === 'ignore' ? 'ignored' : near });
      }
    }
  }
  return out;
}

/** The values of every header with this name, in file order (`requires` may appear several times). */
export function headerValues(text: string, name: string): string[] {
  return readHeaders(text).filter((h) => h.name === name).map((h) => h.value);
}

/**
 * The text with the headers called `name` replaced by one line per value, at the place of the
 * first old one, or at the top of the file when there was none. No values removes them. Everything
 * else, including the line ends, stays as it was.
 */
export function withHeader(text: string, name: string, values: string[]): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const wanted = values.map((v) => `// ${name}: ${v}`);
  const isOurs = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('//')) return false;
    return trimmed.slice(2).trim().match(PROPERTY)?.[1] === name;
  };
  const first = lines.findIndex(isOurs);
  const kept = lines.filter((line) => !isOurs(line));
  const at = first < 0 ? 0 : first;
  // Lines before the first old header all stay, so its place is the same number of lines in.
  kept.splice(at, 0, ...wanted);
  return kept.join(eol);
}

/** The smallest single replacement that turns `before` into `after`; null if they are equal. */
export function minimalEdit(before: string, after: string): { start: number; end: number; text: string } | null {
  if (before === after) return null;
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore--;
    endAfter--;
  }
  return { start, end: endBefore, text: after.slice(start, endAfter) };
}
