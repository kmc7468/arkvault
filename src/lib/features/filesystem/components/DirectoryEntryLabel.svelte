<script lang="ts">
  import type { ClassValue } from "svelte/elements";
  import { IconLabel, IconTile } from "#lib/ui/index.ts";
  import { getFileIcon } from "./file-icon.ts";

  import IconFolder from "~icons/material-symbols/folder-rounded";
  import IconDriveFolderUpload from "~icons/material-symbols/drive-folder-upload-rounded";
  import IconFavorite from "~icons/material-symbols/favorite-rounded";

  interface Props {
    class?: ClassValue;
    contentType?: string;
    isFavorite?: boolean;
    name: string;
    progress?: number;
    subtext?: string;
    thumbnail?: string;
    thumbnailId?: string;
    type: "directory" | "parent-directory" | "file";
  }

  let {
    class: className,
    contentType,
    isFavorite = false,
    name,
    progress,
    subtext,
    thumbnail,
    thumbnailId,
    type,
  }: Props = $props();
</script>

{#snippet iconSnippet()}
  <div class="relative size-11 shrink-0">
    {#if thumbnail}
      <img
        src={thumbnail}
        alt={name}
        loading="lazy"
        class="size-full rounded-lg object-cover"
        data-thumbnail={thumbnailId}
      />
    {:else if type === "directory"}
      <IconTile icon={IconFolder} color="accent" />
    {:else if type === "parent-directory"}
      <IconTile icon={IconDriveFolderUpload} color="accent" />
    {:else}
      <IconTile icon={getFileIcon(contentType)} />
    {/if}
    {#if isFavorite}
      <IconFavorite
        class="absolute right-0.5 bottom-0.5 text-sm text-favorite"
        style="filter: drop-shadow(0 0 1px white) drop-shadow(0 0 1px white)"
      />
    {/if}
  </div>
{/snippet}

{#snippet subtextSnippet()}
  {subtext}
{/snippet}

<IconLabel
  {iconSnippet}
  {progress}
  subtext={subtext ? subtextSnippet : undefined}
  class={className}
>
  {name}
</IconLabel>
