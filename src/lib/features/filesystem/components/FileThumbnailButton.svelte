<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import type { SummarizedFileInfo } from "#lib/features/filesystem/index.ts";
  import { afterPress } from "#lib/ui/index.ts";
  import ThumbnailBadges from "./ThumbnailBadges.svelte";

  interface Props {
    info: SummarizedFileInfo;
    onclick?: (file: SummarizedFileInfo) => void;
  }

  let { info, onclick }: Props = $props();

  let thumbnail = $derived(getFileThumbnail(info));
</script>

<button
  onclick={afterPress(onclick && (() => onclick(info)))}
  class="relative aspect-square overflow-hidden rounded-sm transition active:scale-95 active:brightness-90"
>
  {#if thumbnail?.url}
    <img
      src={thumbnail?.url}
      alt={info.name}
      class="size-full object-cover"
      data-thumbnail={info.id}
    />
  {:else}
    <div class="size-full bg-gray-100"></div>
  {/if}
  <ThumbnailBadges {info} />
</button>
