<script lang="ts">
  import { invoke, SeelenCommand, Widget } from "@seelen-ui/lib";
  import { t } from "./i18n";
  import { audioBarState } from "./state.svelte";

  $effect(() => {
    Widget.self.ready();
  });

  /** dBFS [-120, 0] to bar height 0..1. */
  function level(db: number): number {
    // Floor at -90 dBFS so background noise does not move the bars, -30 dBFS and up is full height.
    return Math.min(1, Math.max(0, (db + 90) / 60));
  }

  /** Groups the FFT bins into `count` bars, each taking the peak of its group. */
  function toBars(frequencies: number[], count: number): number[] {
    if (frequencies.length === 0) {
      return new Array(count).fill(0);
    }

    const group = Math.max(1, Math.floor(frequencies.length / count));
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      let peak = -120;
      const end = Math.min((i + 1) * group, frequencies.length);
      for (let j = i * group; j < end; j++) {
        const value = frequencies[j]!;
        if (value > peak) peak = value;
      }
      out.push(level(peak));
    }
    return out;
  }

  const bars = $derived(toBars(audioBarState.frequencies, audioBarState.barCount));
  const session = $derived(audioBarState.currentSession);

  async function togglePlayPause() {
    const current = session;
    if (!current) {
      return;
    }
    await invoke(SeelenCommand.MediaTogglePlayPause, { id: current.umid });
  }
</script>

<div class="audio-bar">
  <div class="audio-bar-visualizer" role="img" aria-label={$t("visualizer_label")}>
    {#each bars as height, i (i)}
      <!-- The height is live audio data, so it has to be an inline style. -->
      <span class="audio-bar-segment" style:height={`${Math.max(0.06, height) * 100}%`}></span>
    {/each}
  </div>

  {#if audioBarState.showTrackTitle && session}
    <button class="audio-bar-track" onclick={togglePlayPause} title={$t("play_pause")}>
      <span class="audio-bar-track-title">{session.title}</span>
      {#if session.author}
        <span class="audio-bar-track-author">{session.author}</span>
      {/if}
    </button>
  {/if}
</div>
