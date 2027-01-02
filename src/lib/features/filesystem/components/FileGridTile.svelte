<script lang="ts">
  import type { Snippet } from "svelte";
  import { getFileIcon } from "./file-icon.ts";

  interface Props {
    children?: Snippet; // Over the thumbnail
    contentType: string;
    name: string;
    subtext?: string;
    thumbnail?: string;
    thumbnailId?: string;
  }

  let { children, contentType, name, subtext, thumbnail, thumbnailId }: Props = $props();

  let FileIcon = $derived(getFileIcon(contentType));
</script>

<div class="relative aspect-square overflow-hidden bg-fill">
  {#if thumbnail}
    <img src={thumbnail} alt={name} class="size-full object-cover" data-thumbnail={thumbnailId} />
  {:else}
    <!-- Can't be told apart without the name -->
    <div class="flex size-full flex-col items-center justify-center gap-y-1 px-2 text-center">
      <FileIcon class="shrink-0 text-4xl text-muted" />
      <p class="line-clamp-2 text-xs font-medium break-all">{name}</p>
    </div>
  {/if}
  {#if subtext}
    <p
      class="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-1 text-center text-xs font-medium text-white"
    >
      {subtext}
    </p>
  {/if}
  {@render children?.()}
</div>
