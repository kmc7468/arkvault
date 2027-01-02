<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import type { Entry } from "#lib/features/filesystem/index.ts";
  import { BottomSheet, MenuButton } from "#lib/ui/index.ts";
  import { formatDateTime } from "#lib/utils/index.ts";
  import DirectoryEntryLabel from "./DirectoryEntryLabel.svelte";

  import IconFavorite from "~icons/material-symbols/favorite-rounded";
  import IconFavoriteBorder from "~icons/material-symbols/favorite-outline-rounded";
  import IconLabelOutline from "~icons/material-symbols/label-outline-rounded";
  import IconDownload from "~icons/material-symbols/download-rounded";
  import IconOfflinePin from "~icons/material-symbols/offline-pin-outline-rounded";
  import IconOfflinePinOff from "~icons/material-symbols/offline-pin-off-outline-rounded";
  import IconEdit from "~icons/material-symbols/edit-outline-rounded";
  import IconDelete from "~icons/material-symbols/delete-outline-rounded";

  interface Props {
    entry: Entry | undefined;
    isOpen: boolean;
    onCacheClick: () => void;
    onCategoryClick: () => void;
    onDeleteClick: () => void;
    onDownloadClick: () => void;
    onFavoriteClick: () => void;
    onRenameClick: () => void;
    onUncacheClick?: () => void; // Only if the file is known to be cached
  }

  let {
    entry,
    isOpen = $bindable(),
    onCacheClick,
    onCategoryClick,
    onDeleteClick,
    onDownloadClick,
    onFavoriteClick,
    onRenameClick,
    onUncacheClick,
  }: Props = $props();

  let file = $derived(entry?.type === "file" ? entry : undefined);
  let thumbnail = $derived(file && getFileThumbnail(file));
</script>

{#if entry}
  {@const { name, type, isFavorite } = entry}
  <BottomSheet bind:isOpen>
    <DirectoryEntryLabel
      {type}
      {name}
      contentType={file?.contentType}
      thumbnail={thumbnail?.url}
      subtext={file && formatDateTime(file.createdAt ?? file.lastModifiedAt)}
      class="min-h-16 px-4"
    />
    <div class="mx-4 my-1 h-px bg-outline"></div>
    <MenuButton
      icon={isFavorite ? IconFavorite : IconFavoriteBorder}
      onclick={onFavoriteClick}
      iconClass={isFavorite ? "text-favorite" : undefined}
    >
      {isFavorite ? "즐겨찾기에서 빼기" : "즐겨찾기"}
    </MenuButton>
    {#if file}
      <MenuButton icon={IconLabelOutline} onclick={onCategoryClick}>카테고리</MenuButton>
      <MenuButton icon={IconDownload} onclick={onDownloadClick}>다운로드</MenuButton>
    {/if}
    {#if onUncacheClick}
      <MenuButton icon={IconOfflinePinOff} onclick={onUncacheClick}>앱에서 지우기</MenuButton>
    {:else}
      <MenuButton icon={IconOfflinePin} onclick={onCacheClick}>앱에 보관</MenuButton>
    {/if}
    <MenuButton icon={IconEdit} onclick={onRenameClick}>이름 바꾸기</MenuButton>
    <MenuButton icon={IconDelete} onclick={onDeleteClick} color="danger">삭제</MenuButton>
  </BottomSheet>
{/if}
