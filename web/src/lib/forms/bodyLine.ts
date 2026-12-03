// Forms put new code on a new line below the cursor's line. That only stays inside an event's
// callback when the cursor's line runs from the line of the callback's `{` up to, but not including,
// the line of its closing `}`. On the closing line (or after it, e.g. at the end of a file without a
// final newline) the new line would land behind `})`, outside the event.

interface Callback {
  body: { type: string; start: number; end: number };
}

/** Whether a new line below the line at `offset` lands inside the callback's block body. */
export function insertsInside(source: string, offset: number, callback: Callback): boolean {
  const body = callback.body;
  if (body.type !== 'BlockStatement') return false;
  // The cursor's line must not be above the line with `{` …
  if (offset < body.start && source.slice(offset, body.start).includes('\n')) return false;
  // … and must end before the line with the closing `}`.
  return source.slice(Math.max(offset, body.start), body.end - 1).includes('\n');
}
