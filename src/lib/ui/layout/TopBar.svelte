<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import IconButton from "../buttons/IconButton.svelte";
  import AdaptiveDiv from "./AdaptiveDiv.svelte";

  import IconArrowBack from "~icons/material-symbols/arrow-back-rounded";

  interface Props {
    backIcon?: Component<SvelteHTMLElements["svg"]>;
    backLabel?: string;
    children?: Snippet;
    hasLargeTitle?: boolean;
    onBackClick?: () => void;
    showBackButton?: boolean;
    title?: string;
  }

  // Blurred less and less towards the bottom, not to show where the band ends
  const BLURS = [
    { radius: 3, start: 44, end: 84 },
    { radius: 6, start: 32, end: 76 },
    { radius: 12, start: 20, end: 68 },
  ];

  let {
    backIcon = IconArrowBack,
    backLabel = "뒤로",
    children,
    hasLargeTitle = false,
    onBackClick,
    showBackButton = true,
    title,
  }: Props = $props();
</script>

<!-- Scrolled away, while the buttons stay -->
<div class="flex h-18 shrink-0 items-center px-4">
  {#if hasLargeTitle}
    <h1 class="text-2xl font-bold">{title}</h1>
  {/if}
</div>

<div class="pointer-events-none fixed inset-x-0 top-0 z-10">
  <AdaptiveDiv class="relative h-18">
    {#each BLURS as { radius, start, end } (radius)}
      <div
        data-band
        style:--start="{start}px"
        style:--end="{end}px"
        style:backdrop-filter="blur({radius}px)"
      ></div>
    {/each}
    <div data-band data-veil style:--start="26px" style:--end="84px"></div>
    {#if title}
      <div
        class="absolute inset-x-29 inset-y-0 flex items-center justify-center"
        data-compact-title={hasLargeTitle || undefined}
        aria-hidden={hasLargeTitle}
      >
        <svelte:element this={hasLargeTitle ? "p" : "h1"} class="truncate text-lg font-semibold">
          {title}
        </svelte:element>
      </div>
    {/if}
    <div class="absolute inset-x-3 top-3 flex justify-between">
      {#if showBackButton}
        <div class="pointer-events-auto flex h-12 items-center rounded-full px-px glass">
          <IconButton
            icon={backIcon}
            label={backLabel}
            onclick={onBackClick ?? (() => history.back())}
          />
        </div>
      {:else}
        <div></div>
      {/if}
      {#if children}
        <div class="pointer-events-auto relative flex h-12 items-center rounded-full px-px glass">
          {@render children()}
        </div>
      {/if}
    </div>
  </AdaptiveDiv>
</div>

<style>
  /* Fades out along a smooth curve */
  [data-band] {
    --length: calc(var(--end) - var(--start));
    position: absolute;
    inset: 0 0 auto;
    height: var(--end);
    mask-image: linear-gradient(
      to bottom,
      black var(--start),
      rgb(0 0 0 / 0.94) calc(var(--start) + var(--length) * 0.2),
      rgb(0 0 0 / 0.84) calc(var(--start) + var(--length) * 0.3),
      rgb(0 0 0 / 0.68) calc(var(--start) + var(--length) * 0.4),
      rgb(0 0 0 / 0.5) calc(var(--start) + var(--length) * 0.5),
      rgb(0 0 0 / 0.32) calc(var(--start) + var(--length) * 0.6),
      rgb(0 0 0 / 0.16) calc(var(--start) + var(--length) * 0.7),
      rgb(0 0 0 / 0.06) calc(var(--start) + var(--length) * 0.8),
      transparent var(--end)
    );
  }

  /* The title is still readable over dark photos. Don't make it more transparent */
  [data-veil] {
    background: color-mix(in srgb, var(--backdrop) 72%, transparent);
  }

  /* Invisible unless the page is scrolled */
  [data-band],
  [data-compact-title] {
    opacity: 0;
    animation: appear linear both;
    animation-timeline: scroll(root);
  }
  [data-band] {
    animation-range: 0 2rem;
  }
  [data-compact-title] {
    animation-range: 0.5rem 2rem;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
</style>
