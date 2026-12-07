<script lang="ts">
  // Takes a part of the pack to another one: ticked files go into one zip, and a zip someone sent
  // is read, shown file by file (new, different from yours, the same) and applied with the usual
  // before/after preview. Only scripts, data and assets travel; never config/.
  import Overlay from '../ui/Overlay.svelte';
  import { readAsset, writeAsset } from '../api';
  import { t } from '../i18n.svelte';
  import { classify, isBinaryPath, SHARE_FOLDERS, sharePathProblem, unwrapSharePath, type ShareEntry } from './share';
  import { makeZip, readZip, ZipTooLargeError, type ZipFile } from './zip';

  interface Props {
    /** Every file under kubejs/. */
    paths: string[];
    /** A text file as the editor has it. */
    read: (path: string) => Promise<string>;
    canWrite: (path: string) => boolean;
    /** Shows the text files before and after and writes them; resolves false to stop. */
    onapply: (files: { path: string; content: string }[]) => Promise<boolean>;
    onerror: (error: unknown) => void;
    onclose: () => void;
  }

  let { paths, read, canWrite, onapply, onerror, onclose }: Props = $props();

  let tab = $state<'export' | 'import'>('export');
  let busy = $state(false);
  let message = $state('');

  // ---------------------------------------------------------------- export
  const shareable = $derived(paths.filter((p) => sharePathProblem(p) === null).sort((a, b) => a.localeCompare(b)));
  const groups = $derived(SHARE_FOLDERS.map((folder) => [folder, shareable.filter((p) => p.startsWith(`${folder}/`))] as const).filter(([, list]) => list.length > 0));
  let chosen = $state<Set<string>>(new Set());

  function toggle(path: string) {
    const next = new Set(chosen);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    chosen = next;
  }
  function toggleFolder(list: readonly string[]) {
    const all = list.every((p) => chosen.has(p));
    const next = new Set(chosen);
    for (const p of list) (all ? next.delete(p) : next.add(p));
    chosen = next;
  }

  async function bytesOf(path: string): Promise<Uint8Array | null> {
    if (isBinaryPath(path)) {
      const blob = await readAsset(path);
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
    }
    return new TextEncoder().encode(await read(path));
  }

  async function download() {
    busy = true;
    message = '';
    try {
      const files: ZipFile[] = [];
      for (const path of [...chosen].sort()) {
        const data = await bytesOf(path);
        if (data) files.push({ path, data });
      }
      const zip = makeZip(files);
      const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `kubejs-share-${new Date().toISOString().slice(0, 10)}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      message = t('share.exported', { count: String(files.length) });
    } catch (error) {
      onerror(error);
    } finally {
      busy = false;
    }
  }

  // ---------------------------------------------------------------- import
  let received = $state<{ file: ZipFile; entry: ShareEntry }[]>([]);
  let take = $state<Set<string>>(new Set());
  let zipName = $state('');

  async function open(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    busy = true;
    message = '';
    try {
      if (file.size > 20 * 1024 * 1024) {
        message = t('share.tooLarge');
        received = [];
        return;
      }
      const files = (await readZip(new Uint8Array(await file.arrayBuffer()))).map((f) => ({ ...f, path: unwrapSharePath(f.path) }));
      // The bytes of the files that are already there, to tell the same from the different.
      const there = new Map<string, Uint8Array>();
      for (const f of files) {
        if (sharePathProblem(f.path) === null && paths.includes(f.path)) {
          const data = await bytesOf(f.path).catch(() => null);
          if (data) there.set(f.path, data);
        }
      }
      const entries = classify(files, (p) => there.get(p));
      received = files.map((f, i) => ({ file: f, entry: entries[i] }));
      take = new Set(received.filter((r) => (r.entry.status === 'new' || r.entry.status === 'changed') && canWrite(r.file.path)).map((r) => r.file.path));
      zipName = file.name;
    } catch (error) {
      message =
        error instanceof ZipTooLargeError
          ? t('share.unpackedTooLarge')
          : t('share.notZip', { error: String(error instanceof Error ? error.message : error) });
      received = [];
    } finally {
      busy = false;
    }
  }

  function toggleTake(path: string) {
    const next = new Set(take);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    take = next;
  }

  async function apply() {
    busy = true;
    message = '';
    try {
      const picked = received.filter((r) => take.has(r.file.path));
      const text = picked.filter((r) => !r.entry.binary).map((r) => ({ path: r.file.path, content: new TextDecoder().decode(r.file.data) }));
      // Text files first, with the preview; the player can stop there and nothing is written.
      if (text.length > 0 && !(await onapply(text))) return;
      for (const r of picked.filter((x) => x.entry.binary)) {
        await writeAsset(r.file.path, new Blob([r.file.data as BlobPart], { type: r.file.path.endsWith('.ogg') ? 'audio/ogg' : 'image/png' }));
      }
      message = t('share.applied', { count: String(picked.length) });
      received = [];
    } catch (error) {
      onerror(error);
    } finally {
      busy = false;
    }
  }

  // A file the player may not write is left out, like a skipped one, so the numbers match the rows.
  const writable = (r: (typeof received)[number]) => r.entry.status === 'same' || canWrite(r.file.path);
  const counts = $derived({
    new: received.filter((r) => r.entry.status === 'new' && writable(r)).length,
    changed: received.filter((r) => r.entry.status === 'changed' && writable(r)).length,
    same: received.filter((r) => r.entry.status === 'same').length,
    skipped: received.filter((r) => r.entry.status === 'skipped' || !writable(r)).length,
  });
</script>

<Overlay label={t('share.title')} {onclose} size="wide">
  <div class="head">
    <h2 class="pixel">{t('share.title')}</h2>
    <p>{t('share.hint')}</p>
  </div>
  <div class="tabs" role="tablist">
    <button type="button" role="tab" class="switch" class:on={tab === 'export'} aria-selected={tab === 'export'} onclick={() => (tab = 'export')}>{t('share.export')}</button>
    <button type="button" role="tab" class="switch" class:on={tab === 'import'} aria-selected={tab === 'import'} onclick={() => (tab = 'import')}>{t('share.import')}</button>
  </div>

  {#if tab === 'export'}
    {#if groups.length === 0}
      <p class="note">{t('share.nothing')}</p>
    {:else}
      <div class="list">
        {#each groups as [folder, list] (folder)}
          <label class="folder"><input type="checkbox" checked={list.every((p) => chosen.has(p))} onchange={() => toggleFolder(list)} /> <b>{folder}/</b> <span class="muted">{list.length}</span></label>
          {#each list as path (path)}
            <label class="file"><input type="checkbox" checked={chosen.has(path)} onchange={() => toggle(path)} /> <code>{path.slice(folder.length + 1)}</code></label>
          {/each}
        {/each}
      </div>
    {/if}
    <div class="buttons">
      <span class="muted">{t('share.chosen', { count: String(chosen.size) })}</span>
      <button type="button" onclick={download} disabled={busy || chosen.size === 0}>{t('share.download')}</button>
    </div>
  {:else}
    <p class="muted">{t('share.importHint')}</p>
    <input type="file" accept=".zip,application/zip" onchange={open} disabled={busy} />
    {#if received.length > 0}
      <p class="muted">{zipName}: {t('share.counts', { new: String(counts.new), changed: String(counts.changed), same: String(counts.same), skipped: String(counts.skipped) })}</p>
      <div class="list">
        {#each received as { file, entry } (file.path)}
          <label class="file {entry.status}">
            <input type="checkbox" checked={take.has(file.path)} disabled={entry.status === 'skipped' || entry.status === 'same' || !canWrite(file.path)} onchange={() => toggleTake(file.path)} />
            <code>{file.path}</code>
            <span class="status">{entry.status === 'skipped' ? t(`share.skip.${entry.reason ?? 'path'}` as 'share.skip.path') : !canWrite(file.path) && entry.status !== 'same' ? t('share.noWrite') : t(`share.status.${entry.status}` as 'share.status.new')}</span>
          </label>
        {/each}
      </div>
      <div class="buttons">
        <span class="muted">{t('share.chosen', { count: String(take.size) })}</span>
        <button type="button" onclick={apply} disabled={busy || take.size === 0}>{t('share.apply')}</button>
      </div>
    {/if}
  {/if}
  {#if message}<p class="note">{message}</p>{/if}
</Overlay>

<style>
  .head h2 {
    margin: 0;
  }
  .head p,
  .muted,
  .note {
    color: var(--text-muted);
    font-size: 13px;
  }
  .head p {
    margin: 2px 0 10px;
  }
  .tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
  }
  .switch.on {
    background: var(--brand);
    color: #fff;
  }
  .list {
    max-height: 48vh;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 6px 10px;
    margin: 8px 0;
  }
  .folder {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 6px;
  }
  .file {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 1px 0 1px 22px;
    font-size: 13px;
  }
  .file code {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status {
    color: var(--text-muted);
    flex: none;
  }
  .file.changed .status {
    color: var(--warn, #e5a032);
  }
  .file.skipped {
    opacity: 0.6;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
  }
</style>
