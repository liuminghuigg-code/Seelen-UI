import { invoke, SeelenCommand, SeelenEvent, Settings, subscribe, Widget } from "@seelen-ui/lib";
import type { UserAppWindow } from "@seelen-ui/lib/types";
import { type LazyRune, lazyRune } from "libs/ui/svelte/utils";
import { locale } from "./i18n/index.ts";

/** Which surface opened the preview, it only changes the look of the popup. */
export type PreviewVariant = "dock" | "tray";

const settings = lazyRune(() => Settings.getAsync());
Settings.onChange((s) => (settings.value = s));

// Same rule as the wallpapers: any performance mode other than "Disabled" pauses live rendering
// (static snapshots are shown instead).
const performanceMode = lazyRune(() => invoke(SeelenCommand.StateGetPerformanceMode));
await subscribe(SeelenEvent.StatePerformanceModeChanged, performanceMode.setByPayload);

const interactables = lazyRune<UserAppWindow[]>(() => invoke(SeelenCommand.GetUserAppWindows));
await subscribe(SeelenEvent.UserAppWindowsChanged, interactables.setByPayload);

// The base64 snapshot cache is large: it is only fetched/followed once DWM could not provide
// a live surface for some window.
const previews = lazyRune<Record<string, { data: string }>>(() => invoke(SeelenCommand.GetUserAppWindowsPreviews));
previews.value = {};
let fallbackEnabled = false;
let snapshotRevision = 0;
await subscribe(SeelenEvent.UserAppWindowsPreviewsChanged, (event) => {
  if (fallbackEnabled) {
    snapshotRevision++;
    previews.setByPayload(event);
  }
});

let hwnds = $state<string[]>([]);
/** Where the preview was anchored: dock items use the default skin, tray icons the compact one. */
let variant = $state<PreviewVariant>("dock");
// Bumped on every trigger: the popup may be re-triggered for another dock item while visible.
let triggerCount = $state(0);

Widget.self.onTrigger(({ customArgs }) => {
  hwnds = (customArgs?.hwnds as string[]) ?? [];
  variant = customArgs?.variant === "tray" ? "tray" : "dock";
  triggerCount++;
});

await Promise.all([interactables.init(), settings.init(), performanceMode.init()]);

$effect.root(() => {
  $effect(() => {
    locale.set(settings.value.language);
  });
});

const currentInteractables = $derived.by(() => {
  const all = interactables.value ?? [];
  const byId = new Map(all.map((w) => [w.id, w]));
  // The requested order is the display order: the tray plugin sorts by recency and the dock
  // passes the windows already sorted, so re-sorting here would fight the caller.
  return hwnds.map((id) => byId.get(id)).filter((w): w is UserAppWindow => !!w);
});
const liveEnabled = $derived(performanceMode.value === "Disabled");

class PreviewState {
  enableSnapshotFallback(): void {
    if (fallbackEnabled) return;
    fallbackEnabled = true;
    const revision = snapshotRevision;
    invoke(SeelenCommand.GetUserAppWindowsPreviews).then((value) => {
      if (revision === snapshotRevision) previews.value = value;
    }).catch(console.error);
  }

  get liveEnabled(): boolean {
    return liveEnabled;
  }

  get triggerCount(): number {
    return triggerCount;
  }

  get variant(): PreviewVariant {
    return variant;
  }

  get currentInteractables(): UserAppWindow[] {
    return currentInteractables;
  }

  get previews(): LazyRune<Record<string, { data: string }>> {
    return previews;
  }
}

export const previewState = new PreviewState();
