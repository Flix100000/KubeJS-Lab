// Monaco needs to know where its web workers live. Vite bundles each one as its own file.
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';

self.MonacoEnvironment = {
  getWorker(_workerId: string, label: string) {
    if (label === 'json') return new JsonWorker();
    if (label === 'javascript' || label === 'typescript') return new TsWorker();
    return new EditorWorker();
  },
};

export function languageFor(path: string): string {
  if (path.endsWith('.js')) return 'javascript';
  if (path.endsWith('.json') || path.endsWith('.mcmeta')) return 'json';
  if (path.endsWith('.md')) return 'markdown';
  return 'plaintext';
}

/** A token from app.css as a hex colour Monaco understands (it does not read CSS variables). */
function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

let defined = false;

/** The editor's colours, made from the same tokens as the rest of the page. Returns the theme name. */
export function geodeTheme(): string {
  if (!defined) {
    defined = true;
    const c = (name: string, fallback: string) => token(name, fallback).slice(1);
    monaco.editor.defineTheme('kjslab-geode', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: c('--code-comment', '#6f6a61'), fontStyle: 'italic' },
        { token: 'keyword', foreground: c('--code-keyword', '#c9a0ff') },
        { token: 'string', foreground: c('--code-string', '#a8d977') },
        { token: 'string.key.json', foreground: c('--code-type', '#7fd0e0') },
        { token: 'string.value.json', foreground: c('--code-string', '#a8d977') },
        { token: 'number', foreground: c('--code-number', '#f0a8d0') },
        { token: 'type', foreground: c('--code-type', '#7fd0e0') },
        { token: 'identifier', foreground: c('--text', '#ece7dc') },
        { token: 'delimiter', foreground: c('--text-muted', '#a49e93') },
        { token: 'regexp', foreground: c('--code-function', '#f0c674') },
      ],
      colors: {
        'editor.background': token('--bg', '#17161c'),
        'editor.foreground': token('--text', '#ece7dc'),
        'editorLineNumber.foreground': token('--text-faint', '#7a7569'),
        'editorLineNumber.activeForeground': token('--brand', '#b18cff'),
        'editorCursor.foreground': token('--brand', '#b18cff'),
        'editor.selectionBackground': token('--brand-tint-2', '#342a47'),
        'editor.inactiveSelectionBackground': token('--brand-tint', '#2a2238'),
        'editor.lineHighlightBackground': token('--surface', '#1f1d26'),
        'editor.lineHighlightBorder': token('--surface', '#1f1d26'),
        'editorIndentGuide.background1': token('--line', '#2c2934'),
        'editorWidget.background': token('--surface', '#1f1d26'),
        'editorWidget.border': token('--line-strong', '#3b3448'),
        'editorSuggestWidget.selectedBackground': token('--brand-tint-2', '#342a47'),
        'editorHoverWidget.background': token('--surface', '#1f1d26'),
        'editorGutter.background': token('--bg', '#17161c'),
        'scrollbarSlider.background': token('--line-strong', '#3b3448') + '99',
        'diffEditor.insertedTextBackground': '#8fd14f22',
        'diffEditor.removedTextBackground': '#ef6b6222',
        'diffEditor.insertedLineBackground': '#8fd14f14',
        'diffEditor.removedLineBackground': '#ef6b6214',
        focusBorder: token('--brand', '#b18cff'),
      },
    });
  }
  return 'kjslab-geode';
}

export { monaco };
