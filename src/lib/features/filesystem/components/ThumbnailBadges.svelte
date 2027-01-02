<script lang="ts">
  import type { SummarizedFileInfo } from "../types.ts";

  import IconFavorite from "~icons/material-symbols/favorite-rounded";
  import IconPlayArrow from "~icons/material-symbols/play-arrow";

  interface Props {
    info: Pick<SummarizedFileInfo, "contentType" | "isFavorite">;
    size?: "sm" | "md";
  }

  let { info, size = "md" }: Props = $props();

  // The icons look equally tall, although their shapes fill different parts of the 24x24 boxes
  let { inset, playSize, favoriteSize } = $derived(
    {
      sm: { inset: 3, playSize: 16, favoriteSize: 12 },
      md: { inset: 4, playSize: 22, favoriteSize: 17 },
    }[size],
  );
</script>

<!-- The paddings inside the icons are subtracted from the insets -->
{#if info.contentType.startsWith("video/")}
  <div
    class="absolute text-white"
    style:width="{playSize}px"
    style:left="{inset - (playSize * 8) / 24}px"
    style:bottom="{inset - (playSize * 5) / 24}px"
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
    style:width="{favoriteSize}px"
    style:right="{inset - (favoriteSize * 2) / 24}px"
    style:bottom="{inset - (favoriteSize * 3) / 24}px"
    data-favorite-icon
  >
    <IconFavorite
      class="size-full"
      style="filter: drop-shadow(0 0 1px white) drop-shadow(0 0 1px white)"
    />
  </div>
{/if}
