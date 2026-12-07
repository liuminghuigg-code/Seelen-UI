import { Alignment, type Frame, type PhysicalMonitor } from "@seelen-ui/types";
import { invoke, subscribe } from "../../handlers/mod.ts";
import { SeelenCommand } from "../../handlers/commands.ts";
import { SeelenEvent } from "../../handlers/events.ts";

interface args {
  frame: Frame;
  originX?: Alignment | null;
  originY?: Alignment | null;
}

const monitors = {
  value: [] as PhysicalMonitor[],
};

export async function initMonitorsState(): Promise<void> {
  monitors.value = await invoke(SeelenCommand.SystemGetMonitors);
  subscribe(SeelenEvent.SystemMonitorsChanged, ({ payload }) => {
    monitors.value = payload;
  });
}

function monitorFromPoint(x: number, y: number): PhysicalMonitor | undefined {
  return monitors.value.find(
    (m) => m.rect.left <= x && x < m.rect.right && m.rect.top <= y && y < m.rect.bottom,
  );
}

function primaryMonitor(): PhysicalMonitor | undefined {
  return monitors.value.find((m) => m.isPrimary);
}

export function adjustPositionByPlacement({
  frame: { x, y, width, height },
  originX,
  originY,
}: args): Frame {
  // The anchor is the point the caller asked to attach to; the frame is resolved around it
  // and then placed on the requested side, which is what allows flipping later on.
  const anchorX = x;
  const anchorY = y;

  if (originX === Alignment.Center) {
    x -= width / 2;
  } else if (originX === Alignment.End) {
    x -= width;
  }

  if (originY === Alignment.Center) {
    y -= height / 2;
  } else if (originY === Alignment.End) {
    y -= height;
  }

  const monitor = monitorFromPoint(Math.round(anchorX), Math.round(anchorY)) || primaryMonitor();
  if (monitor) {
    const flipped = flipAcrossAnchor(
      { x, y, width, height },
      { x: anchorX, y: anchorY, originY },
      monitor,
    );
    x = flipped.x;
    y = flipped.y;
  }

  const newFrame = fitIntoMonitor({ x, y, width, height });
  return {
    x: Math.round(newFrame.x),
    y: Math.round(newFrame.y),
    width: Math.round(newFrame.width),
    height: Math.round(newFrame.height),
  };
}

/**
 * Mirrors the frame across its anchor when the requested side does not have room but the
 * opposite one does.
 *
 * A popup opened from the top edge of the screen hangs downwards; if it does not fit,
 * `fitIntoMonitor` would push it back against the edge and clip the items at its top, so
 * instead it is placed above the anchor, the way the OS does for tray menus. The same applies
 * to a popup hanging upwards from the bottom edge.
 */
export function flipAcrossAnchor(
  { x, y, height }: Frame,
  anchor: { x: number; y: number; originY?: Alignment | null },
  monitor: Pick<PhysicalMonitor, "rect">,
): { x: number; y: number } {
  const top = monitor.rect.top;
  const bottom = monitor.rect.bottom;

  const roomBelow = bottom - anchor.y;
  const roomAbove = anchor.y - top;

  const fitsBelow = height <= roomBelow;
  const fitsAbove = height <= roomAbove;

  // Opened downwards (aligned by its top edge) but the screen ends before it does, while
  // there is enough room on the other side of the anchor.
  const openedDownwards = anchor.originY === Alignment.Start || y >= anchor.y;
  if (openedDownwards && !fitsBelow && fitsAbove) {
    return { x, y: anchor.y - height };
  }

  // Opened upwards (aligned by its bottom edge) but the screen starts before it does.
  const openedUpwards = anchor.originY === Alignment.End || y + height <= anchor.y;
  if (openedUpwards && !fitsAbove && fitsBelow) {
    return { x, y: anchor.y };
  }

  return { x, y };
}

export function fitIntoMonitor({ x, y, width, height }: Frame): Frame {
  const monitor = monitorFromPoint(Math.round(x), Math.round(y)) || primaryMonitor();
  if (monitor) {
    width = Math.min(width, monitor.rect.right - monitor.rect.left);
    height = Math.min(height, monitor.rect.bottom - monitor.rect.top);

    const x2 = x + width;
    const y2 = y + height;

    // check left edge
    if (x < monitor.rect.left) {
      x = monitor.rect.left;
    }

    // check top edge
    if (y < monitor.rect.top) {
      y = monitor.rect.top;
    }

    // check right edge
    if (x2 > monitor.rect.right) {
      x = monitor.rect.right - width;
    }

    // check bottom edge
    if (y2 > monitor.rect.bottom) {
      y = monitor.rect.bottom - height;
    }
  }

  return {
    x,
    y,
    width,
    height,
  };
}
