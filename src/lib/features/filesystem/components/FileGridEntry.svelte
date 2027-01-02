<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { afterPress } from "#lib/ui/index.ts";
  import type { SummarizedFileInfo } from "../types.ts";
  import FileGridTile from "./FileGridTile.svelte";
  import ThumbnailBadges from "./ThumbnailBadges.svelte";

  interface Props {
    info: SummarizedFileInfo;
    onclick?: () => void;
    showFavorite?: boolean;
  }

  let { info, onclick, showFavorite = true }: Props = $props();

  let thumbnail = $derived(getFileThumbnail(info));
</script>

<button
  data-entry-container
  onclick={afterPress(onclick)}
  aria-label={info.name}
  class="min-w-0 transition active:scale-95 active:brightness-90"
>
  <FileGridTile
    contentType={info.contentType}
    name={info.name}
    thumbnail={thumbnail?.url}
    thumbnailId={info.id}
  >
    <ThumbnailBadges
      info={{ contentType: info.contentType, isFavorite: showFavorite && info.isFavorite }}
    />
  </FileGridTile>
</button>
