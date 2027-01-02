<script lang="ts">
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { BottomSheet, MenuButton } from "#lib/ui/index.ts";
  import { useContext } from "./service.svelte.ts";

  import IconFavorite from "~icons/material-symbols/favorite-rounded";
  import IconFavoriteBorder from "~icons/material-symbols/favorite-outline-rounded";
  import IconOfflinePin from "~icons/material-symbols/offline-pin-outline-rounded";
  import IconEdit from "~icons/material-symbols/edit-outline-rounded";
  import IconDelete from "~icons/material-symbols/delete-outline-rounded";

  interface Props {
    isOpen: boolean;
    onCacheClick: () => void;
    onDeleteClick: () => void;
    onFavoriteClick: () => void;
    onRenameClick: () => void;
  }

  let {
    isOpen = $bindable(),
    onCacheClick,
    onDeleteClick,
    onFavoriteClick,
    onRenameClick,
  }: Props = $props();
  let context = useContext();
</script>

{#if context.selectedEntry}
  {@const { name, type, isFavorite } = context.selectedEntry}
  <BottomSheet bind:isOpen>
    <DirectoryEntryLabel {type} {name} class="min-h-16 px-4" />
    <div class="mx-4 my-1 h-px bg-outline"></div>
    <MenuButton
      icon={isFavorite ? IconFavorite : IconFavoriteBorder}
      onclick={onFavoriteClick}
      iconClass={isFavorite ? "text-favorite" : undefined}
    >
      {isFavorite ? "즐겨찾기에서 해제하기" : "즐겨찾기에 추가하기"}
    </MenuButton>
    <MenuButton icon={IconOfflinePin} onclick={onCacheClick}>앱에 보관</MenuButton>
    <MenuButton icon={IconEdit} onclick={onRenameClick}>이름 바꾸기</MenuButton>
    <MenuButton icon={IconDelete} onclick={onDeleteClick} color="danger">삭제하기</MenuButton>
  </BottomSheet>
{/if}
