<script lang="ts">
  import { styleToString } from "../../utils";
  import type { EvaluatedButtonProps } from "./definitions";
  import { compileSandboxed } from "libs/ui/svelte/utils/sandbox";
  import { evalActionSanboxed } from "./actionEvaluator";
  import Unknown from "./Unknown.svelte";
  import { settingsState } from "../../state/settings.svelte";
  import { hoverPreviewDelay, onHoverPreviewItemLeave, triggerPreviewWidget } from "../../previewWidget";
  import { onDestroy } from "svelte";

  let {
    parentId,
    style,
    content,
    tooltip,
    onClick,
    onDoubleClick,
    onAuxClick,
    onContextMenu,
    previewHwnds,
  }: EvaluatedButtonProps & { parentId: string } = $props();

  let styleString = $derived(styleToString(style));

  const onClickExec = $derived(compileSandboxed(onClick));
  const onDoubleClickExec = $derived(compileSandboxed(onDoubleClick));
  const onAuxClickExec = $derived(compileSandboxed(onAuxClick));
  const onContextMenuExec = $derived(compileSandboxed(onContextMenu));

  let buttonEl: HTMLButtonElement | undefined = $state();
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  /** Set while the windows preview is open, the plain tooltip would overlap it. */
  let previewOpen = $state(false);

  function cancelHover() {
    clearTimeout(hoverTimer);
  }

  function onPointerEnter(e: PointerEvent) {
    cancelHover();
    const hwnds = previewHwnds ?? [];
    if (e.pointerType !== "mouse" || hwnds.length === 0 || e.buttons !== 0) {
      return;
    }
    if (!settingsState.trayHoverPreview) {
      return;
    }
    hoverTimer = setTimeout(() => {
      if (buttonEl) {
        previewOpen = true;
        triggerPreviewWidget(buttonEl, hwnds, true).catch(console.error);
      }
    }, hoverPreviewDelay());
  }

  function onPointerLeave() {
    cancelHover();
    previewOpen = false;
    if (buttonEl) {
      onHoverPreviewItemLeave(buttonEl);
    }
  }

  onDestroy(cancelHover);
</script>

<button
  bind:this={buttonEl}
  data-skin="transparent"
  data-tooltip={previewOpen ? undefined : tooltip}
  data-tooltip-align-x="Center"
  data-tooltip-align-y={settingsState.popupAlignY}
  data-tooltip-origin-y={settingsState.tooltipY}
  style={styleString}
  onpointerenter={onPointerEnter}
  onpointerleave={onPointerLeave}
  onpointerdown={cancelHover}
  onclick={(e) => {
    // the second click of a double click is handled by `onDoubleClick`
    if (onDoubleClickExec && e.detail === 2) {
      return;
    }
    if (onClickExec) {
      evalActionSanboxed(parentId, onClickExec, {});
    }
  }}
  ondblclick={() => {
    if (onDoubleClickExec) {
      evalActionSanboxed(parentId, onDoubleClickExec, {});
    }
  }}
  onauxclick={(e) => {
    if (e.button !== 1) {
      return;
    }
    if (onAuxClickExec) {
      evalActionSanboxed(parentId, onAuxClickExec, {});
    }
  }}
  oncontextmenu={(e) => {
    if (onContextMenuExec) {
      e.stopPropagation(); // avoid opening the context menu of the module/item
      evalActionSanboxed(parentId, onContextMenuExec, {});
    }
  }}
>
  <Unknown {parentId} {content} />
</button>
