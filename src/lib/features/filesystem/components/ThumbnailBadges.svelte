<script lang="ts">
  import type { SummarizedFileInfo } from "../types.ts";

  import IconFavorite from "~icons/material-symbols/favorite-rounded";
  import IconPlayArrow from "~icons/material-symbols/play-arrow-rounded";

  interface Props {
    info: Pick<SummarizedFileInfo, "contentType" | "isFavorite">;
    size?: "sm" | "md";
  }

  let { info, size = "md" }: Props = $props();

  // The shapes don't fill their 24x24 boxes
  const LAYOUTS = {
    sm: {
      play: { size: 16, left: -2.33, bottom: -0.33 },
      favorite: { size: 12, right: 2, bottom: 1.5 },
    },
    md: {
      play: { size: 22, left: 3, bottom: 3 },
      favorite: { size: 16, right: 4, bottom: 4 },
    },
  };
  let { play, favorite } = $derived(LAYOUTS[size]);
</script>

{#if info.contentType.startsWith("video/")}
  <div
    class="absolute text-white"
    style:width="{play.size}px"
    style:left="{play.left}px"
    style:bottom="{play.bottom}px"
    data-video-icon
  >
    <IconPlayArrow
      class="size-full"
      style="filter: drop-shadow(0 0 1px black) drop-shadow(0 0 1px black)"
    />
  </div>
{/if}
{#if info.isFavorite}
  <div
    class="absolute text-favorite"
    style:width="{favorite.size}px"
    style:right="{favorite.right}px"
    style:bottom="{favorite.bottom}px"
    data-favorite-icon
  >
    <IconFavorite
      class="size-full"
      style="filter: drop-shadow(0 0 1px white) drop-shadow(0 0 1px white)"
    />
  </div>
{/if}
