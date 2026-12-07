const GUIDS_TO_IGNORE = [
  "7820ae73-23e3-4229-82c1-e41cb67d5b9c", // speaker volument icon
  "7820ae74-23e3-4229-82c1-e41cb67d5b9c", // network icon
  "7820ae75-23e3-4229-82c1-e41cb67d5b9c", // battery icon
];

/** Normalizes a path so the icon executable can be compared with a window's process path. */
function normalizePath(path) {
  if (!path) return "";
  return String(path).replace(/\//g, "\\").toLowerCase();
}

/**
 * Indexes the open windows by the executable that owns them.
 *
 * Chat clients open one window per conversation, so this doubles as the list of conversations
 * their tray icon is showing. Built once per render instead of scanning the list per icon.
 */
function windowsByExecutable() {
  const index = new Map();

  // newest interactions first, like the taskbar groups, so the buckets stay sorted
  const sorted = (windows || []).slice().sort(
    (a, b) => (b.lastForegroundAt || 0) - (a.lastForegroundAt || 0),
  );

  for (const win of sorted) {
    const processPath = normalizePath(win.process && win.process.path);
    if (!processPath) continue;

    const keys = [processPath, processPath.split("\\").pop()];
    for (const key of keys) {
      if (!key) continue;
      const bucket = index.get(key);
      if (bucket) {
        bucket.push(win);
      } else {
        index.set(key, [win]);
      }
    }
  }

  return index;
}

const windowsIndex = windowsByExecutable();

/** Windows owned by the app that registered the tray icon. */
function windowsOf(icon) {
  const exe = normalizePath(icon.executablePath);
  if (!exe) return [];

  // full path first, file name only as a fallback for icons without a usable path
  return windowsIndex.get(exe) || windowsIndex.get(exe.split("\\").pop()) || [];
}

const items = trayIcons
  .filter((icon) => icon.isVisible && icon.isPromoted && !GUIDS_TO_IGNORE.includes(icon.guid))
  .map((icon) => {
    const onClick = `invoke(SeelenCommand.SendSystemTrayIconAction, {
        id: "${icon.sessionId}",
        action: "LeftClick",
      })`;

    const onDoubleClick = `invoke(SeelenCommand.SendSystemTrayIconAction, {
        id: "${icon.sessionId}",
        action: "LeftDoubleClick",
      })`;

    const onAuxClick = `invoke(SeelenCommand.SendSystemTrayIconAction, {
        id: "${icon.sessionId}",
        action: "MiddleClick",
      })`;

    const onContextMenu = `invoke(SeelenCommand.SendSystemTrayIconAction, {
        id: "${icon.sessionId}",
        action: "RightClick",
      })`;

    return Button({
      tooltip: icon.tooltip,
      onClick,
      onDoubleClick,
      onAuxClick,
      onContextMenu,
      // hovering the icon previews the windows (conversations) of the app
      previewHwnds: windowsOf(icon).map((win) => win.id),
      content: Image({
        path: icon.iconPath,
        version: icon.iconImageHash,
        // single color glyphs drawn for the taskbar theme, tinted by the theme instead
        isMask: icon.isGlyph,
      }),
    });
  });

const OverflowButton = Button({
  tooltip: "System Tray",
  content: Icon({ name: "IoIosArrowDropdown" }),
  onClick: `trigger("@seelen/system-tray");`,
});
items.push(OverflowButton);

if (self.placement === "left") {
  items.reverse();
}

return items;
