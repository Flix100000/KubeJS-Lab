// UI strings live here and nowhere else. English and German only, like the mod's lang files.

const en = {
  'files.title': 'Files',
  'files.empty': 'The kubejs folder is empty.',
  'editor.placeholder': 'Pick a script on the left.',
  'action.save': 'Save',
  'action.reload': 'Reload scripts',
  'action.refresh': 'Refresh file list',
  'status.saved': 'Saved {path}',
  'status.reloading': 'Reloading data and server scripts…',
  'status.unsaved': 'unsaved',
  'error.noToken': 'No access token. Open the editor with /kjseditor in game.',
  'error.unauthorized': 'The link is no longer valid: you left the server, or the game was closed. Run /kjseditor again.',
  'error.offline': 'The game is not reachable. Is the world still open?',
  'error.generic': 'Error: {message}',
  'confirm.leave': 'You have unsaved changes.',
  'lang.switch': 'Deutsch',
  'action.newFile': 'New file',
  'action.newFolder': 'New folder',
  'menu.newFile': 'New file…',
  'menu.newFolder': 'New folder…',
  'menu.rename': 'Rename…',
  'menu.delete': 'Delete',
  'dialog.newFile.title': 'New file in {folder}',
  'dialog.newFile.hint': 'For example recipes.js. Use / for subfolders. Without an extension, .js is added.',
  'dialog.newFolder.title': 'New folder in {folder}',
  'dialog.rename.title': 'Rename {name}',
  'dialog.rename.hint': 'A path with / moves it to another folder.',
  'dialog.delete.title': 'Delete {name}?',
  'dialog.delete.message': 'It is moved to kjseditor/trash in the game folder, so KubeJS no longer loads it.',
  'dialog.delete.dirty': 'Unsaved changes in it will be lost.',
  'dialog.create': 'Create',
  'dialog.rename': 'Rename',
  'dialog.delete': 'Delete',
  'dialog.cancel': 'Cancel',
  'status.created': 'Created {path}',
  'status.renamed': 'Renamed to {path}',
  'status.deleted': 'Moved {path} to the trash',
  'error.unsavedRename': 'Save or undo the changes in {path} first.',
  'action.history': 'History',
  'action.trash': 'Trash',
  'history.title': 'History of {path}',
  'history.empty': 'No earlier versions yet. Every save keeps the version it replaces.',
  'history.hint': 'Left: the selected version. Right: the file as it is now in the editor.',
  'history.restore': 'Restore this version',
  'history.close': 'Close',
  'history.size': '{size} bytes',
  'dialog.restoreVersion.title': 'Restore the version from {time}?',
  'dialog.restoreVersion.message': 'It is saved as the new content of the file. The current content stays in the history.',
  'dialog.restoreVersion.dirty': 'Unsaved changes are replaced as well.',
  'dialog.restore': 'Restore',
  'status.versionRestored': 'Restored {path} to the version from {time}',
  'trash.title': 'Trash',
  'trash.empty': 'The trash is empty.',
  'trash.restore': 'Restore',
  'trash.deletedAt': 'deleted {time}',
  'dialog.restoreAs.title': '{path} already exists',
  'dialog.restoreAs.message': 'Pick another name to restore it under.',
  'status.restored': 'Restored {path} from the trash',
  'conflict.changed': '{path} was changed by another program',
  'conflict.deleted': '{path} was deleted by another program',
  'conflict.hint': 'Left: the file on disk. Right: your version, which you can still edit.',
  'conflict.keep': 'Keep mine and save',
  'conflict.load': 'Load the version on disk',
  'conflict.closeFile': 'Close without saving',
  'status.conflict': '{path} was changed outside the editor. Compare and decide which version to keep.',
  'status.reloadedFromDisk': '{path} was changed outside the editor and reloaded. Ctrl+Z brings back the previous text.',
  'status.loadedFromDisk': 'Loaded the version of {path} on disk',
  'action.problems': 'Problems ({count})',
  'action.reloading': 'Reloading…',
  'problems.title': 'Problems',
  'problems.empty': 'KubeJS reported no errors or warnings.',
  'problems.hint': 'Reload scripts reloads server scripts. Client scripts reload with F3+T, startup scripts need a game restart.',
  'problems.close': 'Hide problems',
  'problems.unknownFile': 'unknown script',
  'problems.type.startup': 'startup',
  'problems.type.server': 'server',
  'problems.type.client': 'client',
  'status.reloaded': 'Reload done: {errors} errors, {warnings} warnings.',
  'dialog.syntax.title': '{path} has syntax errors',
  'dialog.syntax.message': 'KubeJS cannot load this script until they are fixed. Line {line}: {message}',
  'dialog.saveAnyway': 'Save anyway',
  'error.forbidden': 'Not allowed: {message}.',
  'status.readOnly': 'read-only',
  'user.title': 'Signed in as {name}. The link only works while you are on this server.',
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
  'status.reloading': 'Daten und Server-Scripts werden neu geladen…',
  'status.unsaved': 'ungespeichert',
  'error.noToken': 'Kein Zugangs-Token. Öffne den Editor im Spiel mit /kjseditor.',
  'error.unauthorized': 'Der Link gilt nicht mehr: Du hast den Server verlassen oder das Spiel geschlossen. Führe /kjseditor erneut aus.',
  'error.offline': 'Das Spiel ist nicht erreichbar. Ist die Welt noch offen?',
  'error.generic': 'Fehler: {message}',
  'confirm.leave': 'Du hast ungespeicherte Änderungen.',
  'lang.switch': 'English',
  'action.newFile': 'Neue Datei',
  'action.newFolder': 'Neuer Ordner',
  'menu.newFile': 'Neue Datei…',
  'menu.newFolder': 'Neuer Ordner…',
  'menu.rename': 'Umbenennen…',
  'menu.delete': 'Löschen',
  'dialog.newFile.title': 'Neue Datei in {folder}',
  'dialog.newFile.hint': 'Zum Beispiel recipes.js. Mit / legst du Unterordner an. Ohne Endung wird .js ergänzt.',
  'dialog.newFolder.title': 'Neuer Ordner in {folder}',
  'dialog.rename.title': '{name} umbenennen',
  'dialog.rename.hint': 'Ein Pfad mit / verschiebt es in einen anderen Ordner.',
  'dialog.delete.title': '{name} löschen?',
  'dialog.delete.message': 'Es wird nach kjseditor/trash im Spielordner verschoben, KubeJS lädt es dann nicht mehr.',
  'dialog.delete.dirty': 'Ungespeicherte Änderungen darin gehen verloren.',
  'dialog.create': 'Anlegen',
  'dialog.rename': 'Umbenennen',
  'dialog.delete': 'Löschen',
  'dialog.cancel': 'Abbrechen',
  'status.created': '{path} angelegt',
  'status.renamed': 'Umbenannt in {path}',
  'status.deleted': '{path} in den Papierkorb verschoben',
  'error.unsavedRename': 'Speichere oder verwirf zuerst die Änderungen in {path}.',
  'action.history': 'Verlauf',
  'action.trash': 'Papierkorb',
  'history.title': 'Verlauf von {path}',
  'history.empty': 'Noch keine früheren Versionen. Jedes Speichern hebt die Version auf, die es ersetzt.',
  'history.hint': 'Links: die gewählte Version. Rechts: die Datei, wie sie jetzt im Editor steht.',
  'history.restore': 'Diese Version wiederherstellen',
  'history.close': 'Schließen',
  'history.size': '{size} Bytes',
  'dialog.restoreVersion.title': 'Version vom {time} wiederherstellen?',
  'dialog.restoreVersion.message': 'Sie wird als neuer Inhalt der Datei gespeichert. Der aktuelle Inhalt bleibt im Verlauf.',
  'dialog.restoreVersion.dirty': 'Ungespeicherte Änderungen werden ebenfalls ersetzt.',
  'dialog.restore': 'Wiederherstellen',
  'status.versionRestored': '{path} auf die Version vom {time} zurückgesetzt',
  'trash.title': 'Papierkorb',
  'trash.empty': 'Der Papierkorb ist leer.',
  'trash.restore': 'Wiederherstellen',
  'trash.deletedAt': 'gelöscht {time}',
  'dialog.restoreAs.title': '{path} gibt es schon',
  'dialog.restoreAs.message': 'Wähle einen anderen Namen, unter dem es wiederhergestellt wird.',
  'status.restored': '{path} aus dem Papierkorb wiederhergestellt',
  'conflict.changed': '{path} wurde von einem anderen Programm geändert',
  'conflict.deleted': '{path} wurde von einem anderen Programm gelöscht',
  'conflict.hint': 'Links: die Datei auf der Festplatte. Rechts: deine Version, die du noch bearbeiten kannst.',
  'conflict.keep': 'Meine behalten und speichern',
  'conflict.load': 'Version von der Festplatte laden',
  'conflict.closeFile': 'Schließen ohne Speichern',
  'status.conflict': '{path} wurde außerhalb des Editors geändert. Vergleiche und entscheide, welche Version bleibt.',
  'status.reloadedFromDisk': '{path} wurde außerhalb des Editors geändert und neu geladen. Strg+Z holt den vorherigen Text zurück.',
  'status.loadedFromDisk': 'Version von {path} von der Festplatte geladen',
  'action.problems': 'Probleme ({count})',
  'action.reloading': 'Lädt neu…',
  'problems.title': 'Probleme',
  'problems.empty': 'KubeJS hat keine Fehler oder Warnungen gemeldet.',
  'problems.hint': 'Scripts neu laden lädt die Server-Scripts. Client-Scripts lädt F3+T neu, Startup-Scripts brauchen einen Neustart des Spiels.',
  'problems.close': 'Probleme ausblenden',
  'problems.unknownFile': 'unbekanntes Script',
  'problems.type.startup': 'startup',
  'problems.type.server': 'server',
  'problems.type.client': 'client',
  'status.reloaded': 'Neu geladen: {errors} Fehler, {warnings} Warnungen.',
  'dialog.syntax.title': '{path} hat Syntaxfehler',
  'dialog.syntax.message': 'KubeJS kann dieses Script erst laden, wenn sie behoben sind. Zeile {line}: {message}',
  'dialog.saveAnyway': 'Trotzdem speichern',
  'error.forbidden': 'Nicht erlaubt: {message}.',
  'status.readOnly': 'schreibgeschützt',
  'user.title': 'Angemeldet als {name}. Der Link funktioniert nur, solange du auf diesem Server bist.',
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

/** A date and time in the current UI language. */
export function formatTime(millis: number): string {
  return new Date(millis).toLocaleString(locale.lang === 'de' ? 'de-DE' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
}
