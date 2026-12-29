<script lang="ts">
  import type { Snippet } from "svelte";
  import { fade } from "svelte/transition";
  import { formatDuration } from "#lib/utils/index.ts";

  import IconFullscreen from "~icons/material-symbols/fullscreen";
  import IconPause from "~icons/material-symbols/pause";
  import IconPlayArrow from "~icons/material-symbols/play-arrow";
  import IconVolumeOff from "~icons/material-symbols/volume-off";
  import IconVolumeUp from "~icons/material-symbols/volume-up";

  interface Props {
    children?: Snippet;
    currentTime: number;
    duration: number;
    isInfoOpen: boolean;
    isMuted: boolean;
    isPaused: boolean;
    onFullscreenClick: () => void;
  }

  let {
    children,
    currentTime = $bindable(),
    duration,
    isInfoOpen,
    isMuted = $bindable(),
    isPaused = $bindable(),
    onFullscreenClick,
  }: Props = $props();
</script>

<div class="pointer-events-none absolute inset-0" transition:fade={{ duration: 150 }}>
  <div class="absolute inset-0 flex items-center justify-center">
    <button
      onclick={() => (isPaused = !isPaused)}
      class="pointer-events-auto rounded-full bg-black/50 p-3 text-4xl active:bg-black/70"
      data-play-button
    >
      {#if isPaused}
        <IconPlayArrow />
      {:else}
        <IconPause />
      {/if}
    </button>
  </div>
  <div
    class={[
      "pointer-events-auto absolute inset-x-0 space-y-3 px-4",
      isInfoOpen ? "bottom-1" : "bottom-30",
    ]}
  >
    {@render children?.()}
    <div class="flex items-center gap-x-3 text-xs tabular-nums">
      <span>{formatDuration(currentTime)}</span>
      <!-- Dragging it doesn't scroll the slides -->
      <input
        type="range"
        min="0"
        max={Number.isFinite(duration) ? duration : currentTime}
        step="any"
        value={currentTime}
        oninput={(e) => (currentTime = e.currentTarget.valueAsNumber)}
        class="h-8 min-w-0 grow touch-none accent-white"
      />
      {#if Number.isFinite(duration)}
        <span>{formatDuration(duration)}</span>
      {/if}
      <button
        onclick={() => (isMuted = !isMuted)}
        class="rounded-full p-1 text-xl active:bg-white/20"
      >
        {#if isMuted}
          <IconVolumeOff />
        {:else}
          <IconVolumeUp />
        {/if}
      </button>
      <button onclick={onFullscreenClick} class="rounded-full p-1 text-xl active:bg-white/20">
        <IconFullscreen />
      </button>
    </div>
  </div>
</div>
