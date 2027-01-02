<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { afterPress, longPress } from "#lib/ui/index.ts";
  import type { SummarizedFileInfo } from "../types.ts";
  import FileGridTile from "./FileGridTile.svelte";
  import ThumbnailBadges from "./ThumbnailBadges.svelte";

  interface Props {
    info: SummarizedFileInfo;
    isSelected?: boolean;
    onclick?: () => void;
    onLongPress?: () => void;
    showFavorite?: boolean;
  }

  let { info, isSelected, onclick, onLongPress, showFavorite = true }: Props = $props();

  let thumbnail = $derived(getFileThumbnail(info));
</script>

<button
  data-entry-container
  {@attach longPress(() => onLongPress)}
  onclick={afterPress(onclick)}
  role={isSelected !== undefined ? "checkbox" : undefined}
  aria-checked={isSelected}
  aria-label={info.name}
  class="min-w-0 transition select-none active:scale-95 active:brightness-90"
>
  <FileGridTile
    contentType={info.contentType}
    {isSelected}
    name={info.name}
    thumbnail={thumbnail?.url}
    thumbnailId={info.id}
  >
    <ThumbnailBadges
      info={{ contentType: info.contentType, isFavorite: showFavorite && info.isFavorite }}
    />
  </FileGridTile>
</button>
