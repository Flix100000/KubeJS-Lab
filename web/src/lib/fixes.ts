// Quick fixes (the light bulb, Ctrl+.) for the hints of checks.ts that know how to repair
// themselves. The checker hands over its findings per model; the provider offers the ones under
// the cursor, as long as the text there is still what the finding was made for.

import * as monaco from 'monaco-editor';
import type { Finding } from './checks';

const remembered = new Map<string, Required<Finding>['fix'][]>();

/** Keeps the fixes of the latest check of this model (none clears them). */
export function rememberFixes(model: monaco.editor.ITextModel, findings: Finding[]): void {
  const fixes = findings.flatMap((f) => (f.fix ? [f.fix] : []));
  if (fixes.length > 0) remembered.set(model.uri.toString(), fixes);
  else remembered.delete(model.uri.toString());
}

let registered = false;

export function registerFixes(): void {
  if (registered) return;
  registered = true;
  monaco.languages.registerCodeActionProvider('javascript', {
    provideCodeActions(model, range) {
      const actions: monaco.languages.CodeAction[] = [];
      for (const fix of remembered.get(model.uri.toString()) ?? []) {
        const from = model.getPositionAt(fix.start);
        const to = model.getPositionAt(fix.end);
        const fixRange = new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column);
        if (!fixRange.intersectRanges(range) && !fixRange.containsRange(range)) continue;
        // Typing moved the text since the check: do nothing rather than damage another place.
        if (model.getValueInRange(fixRange) !== fix.expected) continue;
        actions.push({
          title: fix.title,
          kind: 'quickfix',
          isPreferred: true,
          edit: { edits: [{ resource: model.uri, versionId: model.getVersionId(), textEdit: { range: fixRange, text: fix.text } }] },
        });
      }
      return { actions, dispose() {} };
    },
  });
}
