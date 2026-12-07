<script lang="ts" module>
  /** What the texture editor opens. */
  export interface TextureRequest {
    /** The file below kubejs/, e.g. `assets/kubejs/textures/item/ruby.png`. */
    path: string;
    /** Size of a new, empty picture, e.g. 32×16 for a painting two blocks wide; 16×16 if not given. */
    blankSize?: [number, number];
    /** Resolves true once a picture was saved. */
    resolve: (saved: boolean) => void;
  }
</script>

<script lang="ts">
  import Dialog, { type DialogRequest } from '../Dialog.svelte';
  import Loading from '../ui/Loading.svelte';
  import { onMount } from 'svelte';
  import { createFile, readAsset, readFile, textureUrl, writeAsset, writeFile } from '../api';
  import { t } from '../i18n.svelte';
  import type { Pick, PickKind } from '../Picker.svelte';
  import EffectNote from '../help/EffectNote.svelte';
  import { addFrame, blank, colorsOf, copy, fill, flip, frameCount, frameOf, fromHex, get, mcmeta, oreOverlay, readMcmeta, removeFrame, resize, set, tint, toHex, type Picture, type Rgba } from './pixels';

  interface Props {
    request: TextureRequest;
    pick: (kind: PickKind) => Promise<Pick | null>;
  }
  let { request, pick }: Props = $props();

  type Tool = 'pen' | 'eraser' | 'fill' | 'picker';
  const SIZES = [16, 32, 64];
  const TOOLS: [Tool, string][] = [['pen', '✎'], ['eraser', '⌫'], ['fill', '▧'], ['picker', '⊙']];
  /** Default Minecraft-ish colours for an empty picture. */
  const BASE_COLORS = ['#000000', '#3f3f3f', '#7f7f7f', '#bfbfbf', '#ffffff', '#7f3300', '#c64b2b', '#e8a33c', '#f6e05e', '#5aa02c', '#2e7d32', '#3fa7d6', '#2e4fa3', '#7b3fa0', '#d65db1'];

  // svelte-ignore state_referenced_locally
  const [startWidth, startHeight] = request.blankSize ?? [16, 16];
  let picture = $state<Picture>(blank(startWidth, startHeight));
  let tool = $state<Tool>('pen');
  let color = $state('#c64b2b');
  let mirror = $state(false);
  let grid = $state(true);
  let tintColor = $state('#5aa02c');
  /** The colour of the ore a stone is turned into, and which arrangement of it (another number, another look). */
  let oreColor = $state('#d94a4a');
  let orePattern = $state(0);
  /** An animation strip: ticks per frame, smooth blending, and the frame the preview shows now. */
  let frametime = $state(2);
  let interpolate = $state(false);
  let previewFrame = $state(0);
  let tintStrength = $state(0.7);
  let loading = $state(true);
  let saving = $state(false);
  let message = $state('');
  let exists = $state(false);
  let dirty = $state(false);
  let undo: Picture[] = [];
  let redo: Picture[] = [];
  let history = $state(0); // bumps so the undo/redo buttons notice the plain arrays
  const canUndo = $derived((void history, undo.length > 0));
  const canRedo = $derived((void history, redo.length > 0));

  let canvas: HTMLCanvasElement | undefined = $state();
  let fileInput: HTMLInputElement | undefined = $state();

  /** Pixels on screen per texture pixel: the canvas stays about 384 px wide. */
  const zoom = $derived(Math.max(2, Math.floor(384 / Math.max(picture.width, picture.height / 2))));
  /** Colours already in the picture, below the fixed base colours so those never move. */
  const used = $derived((void history, colorsOf(picture, 16).filter((c) => !BASE_COLORS.includes(c))));
  const previewUrl = $derived.by(() => {
    void history;
    return toDataUrl(picture);
  });
  const frames = $derived((void history, frameCount(picture)));
  /** The preview of the animation: frame by frame, as fast as the game would play it. */
  const frameUrl = $derived.by(() => {
    void history;
    return frames > 1 ? toDataUrl(frameOf(picture, previewFrame % frames)) : '';
  });
  $effect(() => {
    if (frames <= 1) return;
    const timer = setInterval(() => (previewFrame = (previewFrame + 1) % frames), Math.max(1, Number(frametime) || 1) * 50);
    return () => clearInterval(timer);
  });

  onMount(() => {
    readAsset(request.path)
      .then(async (blob) => {
        if (blob) {
          picture = await decode(blob);
          exists = true;
          // An animation keeps its speed in a file beside the picture.
          const meta = await readFile(`${request.path}.mcmeta`).then((f) => readMcmeta(f.content)).catch(() => null);
          if (meta) {
            frametime = meta.frametime;
            interpolate = meta.interpolate;
          }
        }
      })
      .catch((error) => (message = t('texture.loadFailed', { error: String(error instanceof Error ? error.message : error) })))
      .finally(() => (loading = false));
  });

  $effect(() => draw());

  async function decode(blob: Blob): Promise<Picture> {
    const bitmap = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bitmap.width;
    c.height = bitmap.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    return { width: c.width, height: c.height, data: new Uint8ClampedArray(data) };
  }

  function toCanvas(p: Picture): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = p.width;
    c.height = p.height;
    c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
    return c;
  }
  const toDataUrl = (p: Picture) => toCanvas(p).toDataURL('image/png');

  function draw() {
    void history;
    const p = picture;
    if (!canvas) return;
    canvas.width = p.width * zoom;
    canvas.height = p.height * zoom;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(toCanvas(p), 0, 0, canvas.width, canvas.height);
    if (grid && zoom >= 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < p.width; x++) {
        ctx.moveTo(x * zoom + 0.5, 0);
        ctx.lineTo(x * zoom + 0.5, canvas.height);
      }
      for (let y = 1; y < p.height; y++) {
        ctx.moveTo(0, y * zoom + 0.5);
        ctx.lineTo(canvas.width, y * zoom + 0.5);
      }
      ctx.stroke();
    }
  }

  /** Keeps the state before a change so it can be undone. */
  function remember() {
    undo.push(copy(picture));
    if (undo.length > 100) undo.shift();
    redo = [];
    dirty = true;
    history++;
  }
  function replace(next: Picture) {
    remember();
    picture = next;
  }
  function stepBack() {
    const last = undo.pop();
    if (!last) return;
    redo.push(picture);
    picture = last;
    history++;
  }
  function stepForward() {
    const next = redo.pop();
    if (!next) return;
    undo.push(picture);
    picture = next;
    history++;
  }

  let painting = false;
  /** The last painted pixel, so a fast stroke is joined into a line. */
  let last: [number, number] | null = null;
  function pixelAt(e: PointerEvent): [number, number] {
    const rect = canvas!.getBoundingClientRect();
    return [Math.floor(((e.clientX - rect.left) / rect.width) * picture.width), Math.floor(((e.clientY - rect.top) / rect.height) * picture.height)];
  }
  function paint(x: number, y: number) {
    const c: Rgba = tool === 'eraser' ? [0, 0, 0, 0] : fromHex(color);
    set(picture, x, y, c);
    if (mirror) set(picture, picture.width - 1 - x, y, c);
    history++;
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    const [x, y] = pixelAt(e);
    if (x < 0 || y < 0 || x >= picture.width || y >= picture.height) return;
    // Alt or the picker tool takes the colour under the pointer.
    if (tool === 'picker' || e.altKey) {
      const c = get(picture, x, y);
      if (c[3] > 0) color = toHex(c);
      if (tool === 'picker') tool = 'pen';
      return;
    }
    remember();
    if (tool === 'fill') {
      fill(picture, x, y, fromHex(color));
      if (mirror) fill(picture, picture.width - 1 - x, y, fromHex(color));
      history++;
      return;
    }
    painting = true;
    canvas!.setPointerCapture(e.pointerId);
    paint(x, y);
    last = [x, y];
  }
  function move(e: PointerEvent) {
    if (!painting) return;
    const [x, y] = pixelAt(e);
    const [x0, y0] = last ?? [x, y];
    // Every pixel between the last and this position, so no gaps open up.
    const steps = Math.max(Math.abs(x - x0), Math.abs(y - y0));
    for (let i = 1; i <= steps; i++) paint(Math.round(x0 + ((x - x0) * i) / steps), Math.round(y0 + ((y - y0) * i) / steps));
    if (steps === 0) paint(x, y);
    last = [x, y];
  }
  const up = () => ((painting = false), (last = null));

  /** The discard question is open: its own keys (Escape) must not reach the editor. */
  let asking = false;
  /** The app's own dialog, shown by the editor itself (it also opens inside forms). */
  let question = $state<DialogRequest | null>(null);
  async function mayDiscard(): Promise<boolean> {
    if (!dirty) return true;
    asking = true;
    try {
      return await new Promise<boolean>((resolve) => {
        question = {
          title: t('texture.discard'),
          confirmLabel: t('texture.discardOk'),
          cancelLabel: t('dialog.cancel'),
          danger: true,
          resolve: (result) => {
            question = null;
            resolve(result !== null);
          },
        };
      });
    } finally {
      // The dialog's Escape is still on its way to the window; let it pass first.
      setTimeout(() => (asking = false));
    }
  }

  async function newPicture(width: number, height = width) {
    if (!(await mayDiscard())) return;
    replace(blank(width, height));
  }
  function scaleTo(size: number) {
    replace(resize(picture, size, Math.round((picture.height / picture.width) * size)));
  }

  async function upload(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!file) return;
    try {
      const p = await decode(file);
      if (p.width > 1024 || p.height > 8192) {
        message = t('texture.tooLarge');
        return;
      }
      replace(p);
      message = '';
    } catch {
      message = t('texture.notPicture');
    }
  }

  /** Starts from the texture of an item or block of the game. */
  async function fromGame() {
    const chosen = await pick('item');
    if (!chosen || chosen.prefix) return;
    const [ns, path] = chosen.id.includes(':') ? chosen.id.split(':', 2) : ['minecraft', chosen.id];
    for (const folder of ['item', 'block']) {
      const response = await fetch(textureUrl(ns, `${folder}/${path}`)).catch(() => null);
      if (response?.ok) {
        replace(await decode(await response.blob()));
        message = '';
        return;
      }
    }
    message = t('texture.noTemplate', { id: chosen.id });
  }

  async function save() {
    if (saving) return;
    saving = true;
    message = '';
    try {
      const blob = await new Promise<Blob | null>((ok) => toCanvas(picture).toBlob(ok, 'image/png'));
      if (!blob) throw new Error('PNG');
      await writeAsset(request.path, blob);
      if (frames > 1) await saveMeta();
      dirty = false;
      request.resolve(true);
    } catch (error) {
      message = t('texture.saveFailed', { error: String(error instanceof Error ? error.message : error) });
    } finally {
      saving = false;
    }
  }
  /** The animation speed beside a strip of frames (`<picture>.png.mcmeta`). */
  async function saveMeta() {
    const path = `${request.path}.mcmeta`;
    const text = mcmeta(Number(frametime) || 1, interpolate);
    const old = await readFile(path).catch(() => null);
    if (old) await writeFile(path, text, old.hash);
    else await createFile(path, text);
  }
  async function cancel() {
    if (!(await mayDiscard())) return;
    request.resolve(false);
  }

  // On the window: after the picker ("From the game …") closes, the focus is no longer inside.
  function keydown(e: KeyboardEvent) {
    if (e.defaultPrevented || asking) return; // a picker or the discard question on top handled it
    if (e.key === 'Escape') return cancel();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) stepForward();
      else stepBack();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      stepForward();
    }
  }
</script>

<svelte:window onkeydown={keydown} />
{#if question}<Dialog request={question} />{/if}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onmousedown={cancel}>
  <div class="texture-editor" role="dialog" aria-modal="true" aria-label={t('texture.title')} tabindex="-1" onmousedown={(e) => e.stopPropagation()}>
    <header>
      <h2>{t('texture.title')}</h2>
      <code class="path">{request.path}</code>
    </header>
    <p class="hint">{exists ? t('texture.hintExisting') : t('texture.hintNew')}</p>

    <div class="toolbar">
      <span class="group">
        {#if startWidth !== startHeight}
          <button type="button" class="quiet" onclick={() => newPicture(startWidth, startHeight)} title={t('texture.newHint')}>{t('texture.newSized', { width: String(startWidth), height: String(startHeight) })}</button>
        {/if}
        {#each SIZES as size (size)}
          <button type="button" class="quiet" onclick={() => newPicture(size)} title={t('texture.newHint')}>{t('texture.new', { size: String(size) })}</button>
        {/each}
      </span>
      <span class="group">
        <button type="button" class="quiet" onclick={() => fileInput?.click()}>{t('texture.upload')}</button>
        <input bind:this={fileInput} type="file" accept="image/png" hidden onchange={upload} />
        <button type="button" class="quiet" onclick={fromGame} title={t('texture.fromGameHint')}>{t('texture.fromGame')}</button>
      </span>
    </div>

    <div class="body">
      <div class="tools" role="toolbar" aria-label={t('texture.tools')}>
        {#each TOOLS as [id, icon] (id)}
          <button type="button" class="quiet tool" class:active={tool === id} onclick={() => (tool = id)} title={t(`texture.tool.${id}`)} aria-label={t(`texture.tool.${id}`)}>{icon}</button>
        {/each}
        <span class="sep"></span>
        <button type="button" class="quiet tool" class:active={mirror} onclick={() => (mirror = !mirror)} title={t('texture.mirror')} aria-label={t('texture.mirror')} aria-pressed={mirror}>⇋</button>
        <button type="button" class="quiet tool" class:active={grid} onclick={() => (grid = !grid)} title={t('texture.grid')} aria-label={t('texture.grid')} aria-pressed={grid}>#</button>
        <span class="sep"></span>
        <button type="button" class="quiet tool" onclick={stepBack} disabled={!canUndo} title={t('texture.undo')} aria-label={t('texture.undo')}>↶</button>
        <button type="button" class="quiet tool" onclick={stepForward} disabled={!canRedo} title={t('texture.redo')} aria-label={t('texture.redo')}>↷</button>
      </div>

      <div class="canvas-wrap">
        {#if loading}
          <Loading text={t('blocks.loading')} />
        {:else}
          <canvas bind:this={canvas} class="canvas" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} oncontextmenu={(e) => e.preventDefault()}></canvas>
        {/if}
      </div>

      <div class="side">
        <label class="color">
          <span>{t('texture.color')}</span>
          <input type="color" bind:value={color} />
        </label>
        {#snippet swatches(colors: string[])}
          <div class="palette">
            {#each colors as c (c)}
              <button type="button" class="swatch" class:active={c === color} style:background={c} onclick={() => ((color = c), tool === 'eraser' && (tool = 'pen'))} title={c} aria-label={c}></button>
            {/each}
          </div>
        {/snippet}
        {@render swatches(BASE_COLORS)}
        {#if used.length}
          <span class="section-title">{t('texture.used')}</span>
          {@render swatches(used)}
        {/if}

        <div class="section">
          <span class="section-title">{t('texture.tint')}</span>
          <span class="row">
            <input type="color" bind:value={tintColor} aria-label={t('texture.tintColor')} />
            <input type="range" min="0" max="1" step="0.05" bind:value={tintStrength} aria-label={t('texture.tintStrength')} />
          </span>
          <button type="button" class="quiet" onclick={() => replace(tint(picture, fromHex(tintColor), Number(tintStrength)))}>{t('texture.tintApply')}</button>
        </div>

        <div class="section">
          <span class="section-title">{t('texture.ore')}</span>
          <span class="row">
            <input type="color" bind:value={oreColor} aria-label={t('texture.oreColor')} />
            <button type="button" class="quiet" onclick={() => replace(oreOverlay(picture, fromHex(oreColor), orePattern))} title={t('texture.oreHint')}>{t('texture.oreApply')}</button>
            <button type="button" class="quiet" onclick={() => (orePattern += 1)} title={t('texture.oreAnother')} aria-label={t('texture.oreAnother')}>⟳</button>
          </span>
        </div>

        <div class="section">
          <span class="section-title">{t('texture.animation')} · {t('texture.frames', { count: String(frames) })}</span>
          <span class="row">
            <button type="button" class="quiet" onclick={() => replace(addFrame(picture))} title={t('texture.frameAddHint')}>{t('texture.frameAdd')}</button>
            <button type="button" class="quiet" onclick={() => replace(removeFrame(picture))} disabled={frames <= 1}>{t('texture.frameRemove')}</button>
          </span>
          {#if frames > 1}
            <span class="row">
              <label>{t('texture.frametime')} <input type="number" min="1" step="1" bind:value={frametime} style="width: 4em" /></label>
              <label><input type="checkbox" bind:checked={interpolate} /> {t('texture.interpolate')}</label>
            </span>
            <img src={frameUrl} alt="" width={picture.width * 3} height={picture.width * 3} class="frame" />
          {/if}
        </div>

        <div class="section">
          <span class="section-title">{t('texture.transform')}</span>
          <span class="row">
            <button type="button" class="quiet" onclick={() => replace(flip(picture, true))}>{t('texture.flipH')}</button>
            <button type="button" class="quiet" onclick={() => replace(flip(picture, false))}>{t('texture.flipV')}</button>
          </span>
          <span class="row">
            {#each SIZES.filter((s) => s !== picture.width) as size (size)}
              <button type="button" class="quiet" onclick={() => scaleTo(size)}>{t('texture.scaleTo', { width: String(size), height: String(Math.round((picture.height / picture.width) * size)) })}</button>
            {/each}
          </span>
        </div>

        <div class="section">
          <span class="section-title">{t('texture.preview')} · {picture.width}×{picture.height}</span>
          <span class="row previews">
            <img src={previewUrl} alt="" width={picture.width} height={picture.height} />
            <img src={previewUrl} alt="" width={picture.width * 2} height={picture.height * 2} />
            <img src={previewUrl} alt="" width={picture.width * 4} height={picture.height * 4} />
          </span>
        </div>
      </div>
    </div>

    {#if message}<p class="warn">{message}</p>{/if}
    <EffectNote effect="assets" />
    <p class="hint">{t('texture.serverNote')}</p>
    <div class="buttons">
      <button type="button" class="quiet" onclick={cancel}>{t('dialog.cancel')}</button>
      <button type="button" onclick={save} disabled={saving || loading}>{t('texture.save')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(8, 6, 12, 0.62);
    display: grid;
    place-items: start center;
    padding-top: 4vh;
    z-index: 27;
  }
  .texture-editor {
    width: min(820px, calc(100vw - 32px));
    max-height: 92vh;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    background: var(--bar);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 16px;
    box-shadow:
      0 -3px 0 var(--brand-strong),
      var(--shadow-pop);
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .path {
    color: var(--text-muted);
    font-size: 13px;
    word-break: break-all;
  }
  .hint,
  .toolbar {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
  }
  .group,
  .row {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
    align-items: center;
  }
  .body {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .tools {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .tool {
    width: 34px;
    height: 34px;
    padding: 0;
    font-size: 16px;
  }
  .tool.active {
    background: var(--brand-tint);
    outline: 1px solid var(--brand);
  }
  .sep {
    height: 6px;
  }
  .canvas-wrap {
    flex: none;
  }
  .canvas {
    display: block;
    cursor: crosshair;
    touch-action: none;
    image-rendering: pixelated;
    /* Clear pixels show as the usual checkerboard. */
    background: repeating-conic-gradient(#3a3a3a 0% 25%, #2a2a2a 0% 50%) 0 0 / 16px 16px;
    border: 1px solid var(--line);
  }
  .side {
    flex: 1;
    min-width: 200px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .color {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-muted);
  }
  input[type='color'] {
    width: 40px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--line);
    background: var(--bg);
  }
  .palette {
    display: grid;
    grid-template-columns: repeat(8, 22px);
    gap: 3px;
  }
  .swatch {
    width: 22px;
    height: 22px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .swatch.active {
    outline: 2px solid var(--brand);
  }
  .section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;
  }
  .section-title {
    font-size: 13px;
    color: var(--text-muted);
  }
  .previews {
    align-items: flex-end;
  }
  .previews img {
    image-rendering: pixelated;
    background: repeating-conic-gradient(#3a3a3a 0% 25%, #2a2a2a 0% 50%) 0 0 / 8px 8px;
  }
  .warn {
    margin: 0;
    color: var(--error);
    font-size: 13px;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
