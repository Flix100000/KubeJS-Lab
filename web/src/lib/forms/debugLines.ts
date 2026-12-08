// Own lines on the F3 debug screen, left or right:
//
//   ClientEvents.leftDebugInfo(event => { event.lines.add('…') })

import { quote } from './calls';

export const DEBUG_EVENTS = { left: 'ClientEvents.leftDebugInfo', right: 'ClientEvents.rightDebugInfo' } as const;

export interface DebugLines {
  side: 'left' | 'right';
  lines: string[];
}

/** Reads `ClientEvents.leftDebugInfo(event => { event.lines.add('…') … })`; null if it is something else. */
export function readDebugLines(statement: string): DebugLines | null {
  const head = statement.match(/^ClientEvents\.(left|right)DebugInfo\(\s*(\w+)\s*=>\s*\{([\s\S]*)\}\s*\)\s*;?$/);
  if (!head) return null;
  const [, side, param, body] = head;
  const lines: string[] = [];
  for (const raw of body.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = raw.match(new RegExp(`^${param}\\.lines\\.add\\(\\s*'((?:[^'\\\\]|\\\\.)*)'\\s*\\);?$`));
    if (!m) return null;
    lines.push(m[1].replace(/\\(.)/g, '$1'));
  }
  return { side: side as DebugLines['side'], lines };
}

export function writeDebugLines(d: DebugLines): string {
  const lines = d.lines.filter((l) => l.trim());
  return `${DEBUG_EVENTS[d.side]}(event => {\n${lines.map((l) => `  event.lines.add(${quote(l)})`).join('\n')}\n})`;
}
