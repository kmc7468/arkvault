<script lang="ts">
  import type { Snippet } from "svelte";
  import { getFileIcon } from "./file-icon.ts";

  import IconCheck from "~icons/material-symbols/check-rounded";

  interface Props {
    children?: Snippet; // Over the thumbnail
    contentType: string;
    isSelected?: boolean; // Only while entries are being selected
    name: string;
    subtext?: string;
    thumbnail?: string;
    thumbnailId?: string;
  }

  let { children, contentType, isSelected, name, subtext, thumbnail, thumbnailId }: Props =
    $props();

  let FileIcon = $derived(getFileIcon(contentType));
</script>

<div class="relative aspect-square overflow-hidden bg-accent-soft">
  {#if thumbnail}
    <img
      src={thumbnail}
      alt={name}
      class={["size-full object-cover transition", isSelected && "scale-86 rounded-lg"]}
      data-thumbnail={thumbnailId}
    />
  {:else}
    <!-- Can't be told apart without the name -->
    <div
      class={[
        "flex size-full flex-col items-center justify-center gap-y-1 bg-fill px-2 text-center transition",
        isSelected && "scale-86 rounded-lg",
      ]}
    >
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
  {#if isSelected !== undefined}
    <div
      class={[
        "absolute top-1.5 left-1.5 flex size-6 items-center justify-center rounded-full border-2 border-white text-white",
        isSelected ? "bg-accent" : "bg-black/25",
      ]}
    >
      {#if isSelected}
        <IconCheck />
      {/if}
    </div>
  {:else}
    {@render children?.()}
  {/if}
</div>
