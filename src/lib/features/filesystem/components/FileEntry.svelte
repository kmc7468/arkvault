<script lang="ts">
  import type { Component } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { ActionEntryButton } from "#lib/ui/index.ts";
  import { formatDateTime } from "#lib/utils/index.ts";
  import type { SummarizedFileInfo } from "../types.ts";

  interface Props {
    action?: {
      icon: Component<SvelteHTMLElements["svg"]>;
      label: string;
      onclick: () => void;
      class?: ClassValue;
    };
    info: SummarizedFileInfo;
    isSelected?: boolean;
    onclick?: () => void;
    onLongPress?: () => void;
    showFavorite?: boolean;
    showThumbnail?: boolean;
    subtext?: string;
  }

  let {
    action,
    info,
    isSelected,
    onclick,
    onLongPress,
    showFavorite = true,
    showThumbnail = true,
    subtext,
  }: Props = $props();

  let thumbnail = $derived(showThumbnail ? getFileThumbnail(info) : undefined);
</script>

<ActionEntryButton
  {isSelected}
  {onclick}
  {onLongPress}
  actionButtonIcon={action?.icon}
  actionButtonClass={action?.class}
  actionButtonLabel={action?.label}
  onActionButtonClick={action?.onclick}
>
  <DirectoryEntryLabel
    type="file"
    contentType={info.contentType}
    thumbnail={thumbnail?.url}
    thumbnailId={info.id}
    name={info.name}
    subtext={subtext ?? formatDateTime(info.createdAt ?? info.lastModifiedAt)}
    isFavorite={showFavorite && info.isFavorite}
  />
</ActionEntryButton>
