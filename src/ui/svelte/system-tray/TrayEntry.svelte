<script lang="ts">
  import { type SysTrayIcon, SystrayIconAction } from "@seelen-ui/lib/types";
  import { convertFileSrc } from "@tauri-apps/api/core";
  import { invoke, SeelenCommand } from "@seelen-ui/lib";
  import { createSortable } from "@dnd-kit/svelte/sortable";
  import { MissingIcon } from "libs/ui/svelte/components/Icon";
  import Icon from "libs/ui/svelte/components/Icon/Icon.svelte";
  import { openTrayIconContextMenu } from "./context-menu.svelte";

  interface Props {
    item: SysTrayIcon;
    index: number;
    /** grid mode draws only the icon, list mode draws the icon plus its label and pin button */
    grid?: boolean;
  }

  let { item, index, grid = false }: Props = $props();

  const sortable = createSortable({
    get id() {
      return item.sessionId;
    },
    get index() {
      return index;
    },
  });

  const label = $derived(
    item.tooltip || item.guid || `${item.windowHandle}::${item.uid}`,
  );

  function onClick(event: MouseEvent, id: string) {
    // prevent be triggered by double click
    if (event.detail === 2) {
      return;
    }

    let action = SystrayIconAction.LeftClick;

    if (event.button === 1) {
      action = SystrayIconAction.MiddleClick;
    } else if (event.button === 2) {
      action = SystrayIconAction.RightClick;
    }

    invoke(SeelenCommand.SendSystemTrayIconAction, {
      id,
      action,
    });
  }

  function onDoubleClick(e: MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    invoke(SeelenCommand.SendSystemTrayIconAction, {
      id,
      action: SystrayIconAction.LeftDoubleClick,
    });
  }

  function setPinned(id: string, promoted: boolean) {
    invoke(SeelenCommand.SetSystemTrayIconPromoted, {
      id,
      promoted,
    });
  }

  /**
   * In grid mode the right click opens a menu with the pin action plus the icon's own
   * actions, like the Windows tray overflow panel, instead of forwarding the click
   * straight to the app.
   */
  function onContextMenu(e: MouseEvent, item: SysTrayIcon) {
    e.preventDefault();
    e.stopPropagation();
    openTrayIconContextMenu(item);
  }
</script>

<li
  {@attach sortable.attach}
  class="system-tray-entry"
  class:system-tray-entry-grid={grid}
  data-dragging={sortable.isDragging}
>
  <button
    class="system-tray-item"
    class:system-tray-item-grid={grid}
    data-skin="transparent"
    data-tooltip={grid ? label : undefined}
    onclick={(e) => onClick(e, item.sessionId)}
    ondblclick={(e) => onDoubleClick(e, item.sessionId)}
    onauxclick={(e) => {
      // `auxclick` is also fired for the right button, already handled by `oncontextmenu`
      if (e.button === 1) {
        onClick(e, item.sessionId);
      }
    }}
    oncontextmenu={(e) => (grid ? onContextMenu(e, item) : onClick(e, item.sessionId))}
  >
    <div class="system-tray-item-icon-box">
      {#if !!item.iconPath}
        {#if item.isGlyph}
          <!-- single color glyph drawn for the taskbar theme, tinted by the theme instead -->
          <span
            class="system-tray-item-icon system-tray-item-icon-glyph"
            style:--icon-url={`url("${convertFileSrc(item.iconPath)}?hash=${item.iconImageHash || "null"}")`}
          ></span>
        {:else}
          <img
            class="system-tray-item-icon"
            src={convertFileSrc(item.iconPath) + `?hash=${item.iconImageHash || "null"}`}
            alt=""
          />
        {/if}
      {:else}
        <MissingIcon class="system-tray-item-icon" />
      {/if}
    </div>

    {#if !grid}
      <span class="system-tray-item-label">
        {label}
      </span>
    {/if}
  </button>

  {#if !grid}
    <button
      data-skin="transparent"
      class="system-tray-item-pin"
      disabled={!item.key}
      onclick={() => setPinned(item.sessionId, !item.isPromoted)}
    >
      <Icon name={item.isPromoted ? "TbPinnedOff" : "TbPin"} />
    </button>
  {/if}
</li>
