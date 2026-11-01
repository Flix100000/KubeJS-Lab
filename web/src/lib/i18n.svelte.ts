// UI strings live here and nowhere else. English and German only, like the mod's lang files.

const en = {
  'files.title': 'Files',
  'files.empty': 'The kubejs folder is empty.',
  'editor.placeholder': 'Pick a script on the left.',
  'action.save': 'Save',
  'action.reload': 'Reload scripts',
  'action.refresh': 'Refresh file list',
  'status.saved': 'Saved {path}',
  'status.reloading': 'Reload started. Script errors show up in the KubeJS log.',
  'status.unsaved': 'unsaved',
  'error.noToken': 'No access token. Open the editor with /kjseditor in game.',
  'error.unauthorized': 'The access token is no longer valid. Run /kjseditor again.',
  'error.offline': 'The game is not reachable. Is the world still open?',
  'error.generic': 'Error: {message}',
  'confirm.leave': 'You have unsaved changes.',
  'lang.switch': 'Deutsch',
};

type Key = keyof typeof en;

const de: Record<Key, string> = {
  'files.title': 'Dateien',
  'files.empty': 'Der kubejs-Ordner ist leer.',
  'editor.placeholder': 'Wähle links ein Script aus.',
  'action.save': 'Speichern',
  'action.reload': 'Scripts neu laden',
  'action.refresh': 'Dateiliste aktualisieren',
  'status.saved': '{path} gespeichert',
  'status.reloading': 'Neu laden gestartet. Script-Fehler stehen im KubeJS-Log.',
  'status.unsaved': 'ungespeichert',
  'error.noToken': 'Kein Zugangs-Token. Öffne den Editor im Spiel mit /kjseditor.',
  'error.unauthorized': 'Das Zugangs-Token ist nicht mehr gültig. Führe /kjseditor erneut aus.',
  'error.offline': 'Das Spiel ist nicht erreichbar. Ist die Welt noch offen?',
  'error.generic': 'Fehler: {message}',
  'confirm.leave': 'Du hast ungespeicherte Änderungen.',
  'lang.switch': 'English',
};

const LANG_KEY = 'kjseditor.lang';

function initialLang(): 'en' | 'de' {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored === 'en' || stored === 'de') return stored;
  } catch {
    // Storage can be blocked; the browser language is a fine fallback.
  }
  return navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
}

export const locale = $state({ lang: initialLang() });

export function toggleLang(): void {
  locale.lang = locale.lang === 'en' ? 'de' : 'en';
  try {
    localStorage.setItem(LANG_KEY, locale.lang);
  } catch {
    // Not remembered, still switched.
  }
}

export function t(key: Key, params: Record<string, string> = {}): string {
  const text = (locale.lang === 'de' ? de : en)[key];
  return text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
}
