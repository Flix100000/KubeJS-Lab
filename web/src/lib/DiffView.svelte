<script lang="ts">
  import { onMount } from 'svelte';
  import { geodeTheme, languageFor, monaco } from './monaco';

  interface Props {
    /** Shown read-only on the left. */
    original: string;
    /** Decides the language of the left side. */
    path: string;
    /** The open file's own model: it is the right side and stays editable there. */
    model: monaco.editor.ITextModel;
    onsave: () => void;
  }

  let { original, path, model, onsave }: Props = $props();

  let container: HTMLDivElement;
  let diff: monaco.editor.IStandaloneDiffEditor | undefined = $state();
  let left: monaco.editor.ITextModel | undefined;

  $effect(() => {
    if (!diff) return;
    const previous = left;
    left = monaco.editor.createModel(original, languageFor(path));
    diff.setModel({ original: left, modified: model });
    previous?.dispose();
  });

  onMount(() => {
    const editor = monaco.editor.createDiffEditor(container, {
      theme: geodeTheme(),
      fontFamily: "'IBM Plex Mono', Consolas, monospace",
      automaticLayout: true,
      originalEditable: false,
      minimap: { enabled: false },
      fontSize: 14,
    });
    editor.getModifiedEditor().addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => onsave());
    diff = editor;
    return () => {
      // The diff editor never owns the file's model, only the text shown on the left.
      editor.setModel(null);
      editor.dispose();
      left?.dispose();
    };
  });
</script>

<div class="diff" bind:this={container}></div>

<style>
  .diff {
    flex: 1;
    min-width: 0;
    min-height: 0;
  }
</style>
