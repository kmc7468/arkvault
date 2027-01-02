<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { showErrorToast } from "#lib/features/errors.ts";
  import { getFavorites, type Favorite } from "#lib/features/favorites/index.ts";
  import { EntryList, SelectionTopBar } from "#lib/features/filesystem/components/index.ts";
  import { EntrySelection, type Entry } from "#lib/features/filesystem/index.ts";
  import { EmptyState, TopBar } from "#lib/ui/index.ts";

  import IconFavoriteBorder from "~icons/material-symbols/favorite-outline-rounded";

  let favorites: Favorite[] | undefined = $state.raw();
  let entries = $derived(
    favorites?.map(({ type, details }) => ({ type, ...details }) as Entry) ?? [],
  );

  const selection = new EntrySelection(() => entries);

  let isViewerOpen = $derived(!!page.shallow);

  const loadFavorites = async () => {
    try {
      favorites = await getFavorites();
    } catch (e) {
      showErrorToast(e, "즐겨찾기를 불러오지 못했어요.");
    }
  };

  // Favorites can be changed in the viewer
  $effect(() => {
    if (!isViewerOpen || untrack(() => !favorites)) {
      void loadFavorites();
    }
  });
</script>

<svelte:head>
  <title>즐겨찾기</title>
</svelte:head>

<div class="flex grow flex-col">
  {#if selection.isActive}
    <SelectionTopBar {selection} />
  {:else}
    <TopBar title="즐겨찾기" />
  {/if}
  {#if favorites}
    <EntryList {entries} {selection} from="favorite" showFavorites={false} onChange={loadFavorites}>
      {#snippet placeholder()}
        <EmptyState
          icon={IconFavoriteBorder}
          title="즐겨찾기한 항목이 없어요"
          description="파일이나 폴더의 메뉴에서 추가해 보세요."
        />
      {/snippet}
    </EntryList>
  {/if}
</div>
