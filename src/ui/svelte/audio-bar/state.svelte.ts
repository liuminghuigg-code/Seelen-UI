import { invoke, SeelenCommand, SeelenEvent, Settings, subscribe } from "@seelen-ui/lib";
import type { AudioWaveform, MediaPlayer } from "@seelen-ui/lib/types";
import { lazyRune } from "libs/ui/svelte/utils";
import { locale } from "./i18n";

/** Possible bar counts, mirrors the options declared in the widget metadata. */
const BAR_COUNTS = [16, 32, 48, 64];
const DEFAULT_BAR_COUNT = 32;

// Live spectrum of the system output mix, pushed by the backend at ~20 fps.
// Silence reads as -120 dBFS on every bin. The first call also starts the capture thread.
const waveform = lazyRune<AudioWaveform>(() => invoke(SeelenCommand.GetMediaWaveform));
await subscribe(SeelenEvent.MediaWaveform, waveform.setByPayload);

const mediaSessions = lazyRune<MediaPlayer[]>(() => invoke(SeelenCommand.GetMediaSessions));
await subscribe(SeelenEvent.MediaSessions, mediaSessions.setByPayload);

const settings = lazyRune(() => Settings.getAsync());
Settings.onChange((s) => (settings.value = s));

await Promise.all([waveform.init(), mediaSessions.init(), settings.init()]);

$effect.root(() => {
  $effect(() => {
    locale.set(settings.value.language);
  });
});

class AudioBarState {
  get language(): string {
    return settings.value.language;
  }

  /** Raw FFT bins, already in dBFS. */
  get frequencies(): number[] {
    return waveform.value.frequencies;
  }

  /** The track to display: the one actually playing, otherwise the default session. */
  get currentSession(): MediaPlayer | undefined {
    return (
      mediaSessions.value.find((s) => s.playing) ?? mediaSessions.value.find((s) => s.default)
    );
  }

  get barCount(): number {
    const raw = settings.value.getCurrentWidgetConfig().barCount;
    const parsed = typeof raw === "string" ? parseInt(raw, 10) : Number(raw);
    return BAR_COUNTS.includes(parsed) ? parsed : DEFAULT_BAR_COUNT;
  }

  get showTrackTitle(): boolean {
    const value = settings.value.getCurrentWidgetConfig().showTrackTitle;
    // absent means "not configured yet", the title is on by default
    return value === undefined || value === null ? true : !!value;
  }
}

export const audioBarState = new AudioBarState();
