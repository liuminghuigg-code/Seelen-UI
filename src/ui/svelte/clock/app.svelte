<script lang="ts">
  import { Widget } from "@seelen-ui/lib";
  import { t } from "./i18n";
  import { clockState } from "./state.svelte";

  let now = $state(new Date());

  $effect(() => {
    Widget.self.ready();
  });

  // The clock is refreshed on a schedule aligned to the second/minute boundary, so the display
  // changes exactly when the time changes instead of drifting by the delay of the timer.
  //
  // A chained `setTimeout` (and not a fixed interval) is used because a fixed interval keeps
  // the lateness of every tick: the clock slowly drifts away from the minute boundary and
  // never recovers.
  $effect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;

    // Only the seconds display needs a one second tick, the other styles change on the minute.
    const period = clockState.showSeconds ? 1000 : 60000;

    function tick() {
      now = new Date();
      timeout = setTimeout(tick, period - (Date.now() % period));
    }

    tick();

    return () => {
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
    };
  });

  const timeText = $derived(
    new Intl.DateTimeFormat(clockState.language, {
      hour: "2-digit",
      minute: "2-digit",
      ...(clockState.showSeconds ? { second: "2-digit" } : {}),
      hour12: clockState.hourFormat === "12h",
    }).format(now),
  );

  const dateText = $derived(clockState.formatedDate(now));

  /** Fraction of the day that has already passed, for the progress style. */
  const dayProgress = $derived.by(() => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return (now.getTime() - start.getTime()) / 86400000;
  });

  /**
   * Characters of the time string for the flip and pixel styles.
   * Only digits get a tile; ":", spaces and AM/PM marks stay plain so a 12 hour time with
   * seconds does not turn into a row of empty boxes.
   */
  const timeChars = $derived(
    timeText.split("").map((ch) => ({ ch, digit: /\d/.test(ch), space: /\s/.test(ch) })),
  );
</script>

<div class="clock clock--{clockState.style}" role="img" aria-label={$t("clock_label")}>
  {#if clockState.style === "simple"}
    <div class="clock-time">{timeText}</div>
  {:else if clockState.style === "progress"}
    <div class="clock-time">{timeText}</div>
    <div class="clock-date">{dateText}</div>
    <div
      class="clock-progress"
      role="progressbar"
      aria-valuenow={Math.round(dayProgress * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div class="clock-progress-fill" style:width={`${dayProgress * 100}%`}></div>
    </div>
  {:else if clockState.style === "date"}
    <div class="clock-date clock-date--large">{dateText}</div>
    <div class="clock-time clock-time--small">{timeText}</div>
  {:else if clockState.style === "flip"}
    <div class="clock-flip" aria-hidden="true">
      {#each timeChars as c, i (i)}
        <span
          class="clock-flip-char"
          class:clock-flip-char--sep={!c.digit}
          class:clock-char--space={c.space}
        >{c.ch}</span>
      {/each}
    </div>
    <span class="clock-sr-only">{timeText}</span>
    <div class="clock-date">{dateText}</div>
  {:else if clockState.style === "pixel"}
    <div class="clock-pixel" aria-hidden="true">
      {#each timeChars as c, i (i)}
        <span
          class="clock-pixel-char"
          class:clock-pixel-char--sep={!c.digit}
          class:clock-char--space={c.space}
        >{c.ch}</span>
      {/each}
    </div>
    <span class="clock-sr-only">{timeText}</span>
    <div class="clock-date">{dateText}</div>
  {:else}
    <div class="clock-time">{timeText}</div>
    <div class="clock-date">{dateText}</div>
  {/if}
</div>
