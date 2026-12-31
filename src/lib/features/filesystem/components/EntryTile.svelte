<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { IconTile, afterPress } from "#lib/ui/index.ts";
  import type { SummarizedFileInfo } from "../types.ts";
  import { getFileIcon } from "./file-icon.ts";

  import IconFolder from "~icons/material-symbols/folder-rounded";

  interface Props {
    file?: SummarizedFileInfo; // Only if the entry is a file
    name: string;
    onclick?: () => void;
  }

  let { file, name, onclick }: Props = $props();

  let thumbnail = $derived(file && getFileThumbnail(file));
</script>

<button onclick={afterPress(onclick)} class="w-28 shrink-0 space-y-1.5 transition active:scale-95">
  {#if thumbnail?.url}
    <img
      src={thumbnail.url}
      alt={name}
      class="size-28 rounded-lg object-cover"
      data-thumbnail={file!.id}
    />
  {:else}
    <IconTile
      icon={file ? getFileIcon(file.contentType) : IconFolder}
      color={file ? "neutral" : "accent"}
      class="size-28 text-[2.5rem]"
    />
  {/if}
  <p class="truncate text-left text-sm font-medium">{name}</p>
</button>
