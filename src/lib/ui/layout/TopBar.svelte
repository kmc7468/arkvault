<script lang="ts">
  import type { Snippet } from "svelte";
  import IconButton from "../buttons/IconButton.svelte";
  import AdaptiveDiv from "./AdaptiveDiv.svelte";

  import IconArrowBack from "~icons/material-symbols/arrow-back-rounded";

  interface Props {
    children?: Snippet;
    hasLargeTitle?: boolean;
    onBackClick?: () => void;
    showBackButton?: boolean;
    title?: string;
  }

  let {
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
    <div data-band class="absolute inset-x-0 top-0 h-28"></div>
    {#if title}
      <div
        class="absolute inset-x-29 inset-y-0 flex items-center justify-center"
        data-compact-title={hasLargeTitle || undefined}
        aria-hidden={hasLargeTitle}
      >
        <p class="truncate text-lg font-semibold">{title}</p>
      </div>
    {/if}
    <div class="absolute inset-x-3 top-3 flex justify-between">
      {#if showBackButton}
        <div class="pointer-events-auto flex h-12 items-center rounded-full px-px glass">
          <IconButton
            icon={IconArrowBack}
            label="뒤로"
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
  [data-band] {
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, var(--backdrop) 82%, transparent),
      color-mix(in srgb, var(--backdrop) 70%, transparent) 60%,
      transparent
    );
    backdrop-filter: blur(20px);
    mask-image: linear-gradient(to bottom, black 60%, transparent);
  }

  /* Invisible unless the page is scrolled */
  [data-band],
  [data-compact-title] {
    opacity: 0;
    animation: appear linear both;
    animation-timeline: scroll(root);
  }
  [data-band] {
    animation-range: 0 1rem;
  }
  [data-compact-title] {
    animation-range: 1.5rem 3.5rem;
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
