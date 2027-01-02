<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { showErrorToast } from "#lib/features/errors.ts";
  import { getFavorites, type Favorite } from "#lib/features/favorites/index.ts";
  import {
    Categories,
    CategoryOverlays,
    EntryTile,
  } from "#lib/features/filesystem/components/index.ts";
  import { openFile, useCategory } from "#lib/features/filesystem/index.ts";
  import { Card, TextButton } from "#lib/ui/index.ts";
  import TabTopBar from "../TabTopBar.svelte";

  import IconAdd from "~icons/material-symbols/add-rounded";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  const MAX_FAVORITES = 10;

  let favorites: Favorite[] | undefined = $state.raw();
  let displayedFavorites = $derived(favorites?.slice(0, MAX_FAVORITES) ?? []);

  const category = useCategory(() => "root");
  let categoryInfo = $derived(category.current);
  let categoryOverlays: CategoryOverlays | undefined = $state();

  let isViewerOpen = $derived(!!page.shallow);

  // Favorites can be changed in the viewer
  $effect(() => {
    if (!isViewerOpen || untrack(() => !favorites)) {
      getFavorites()
        .then((res) => (favorites = res))
        .catch((e) => showErrorToast(e, "즐겨찾기를 불러오지 못했어요."));
    }
  });

  const openFavorite = ({ type, details }: Favorite) =>
    type === "file"
      ? openFile(
          details.id,
          favorites!.flatMap((favorite) => (favorite.type === "file" ? [favorite.details] : [])),
          "favorite",
        )
      : goto(`/directory/${details.id}?from=favorite`);
</script>

<svelte:head>
  <title>모음</title>
</svelte:head>

<TabTopBar title="모음" />
<div class="space-y-3" data-screen="sunken">
  <Card title="즐겨찾기">
    {#snippet action()}
      {#if displayedFavorites.length > 0}
        <TextButton size="sm" onclick={() => goto("/favorites")}>모두 보기</TextButton>
      {/if}
    {/snippet}

    {#if displayedFavorites.length > 0}
      <div class="flex scrollbar-none gap-x-2 overflow-x-auto px-4 pt-1 pb-1.5">
        {#each displayedFavorites as favorite (favorite.details.id)}
          <EntryTile
            file={favorite.type === "file" ? favorite.details : undefined}
            name={favorite.details.name}
            onclick={() => openFavorite(favorite)}
          />
        {/each}
      </div>
    {:else}
      <p class="px-4 pt-1 pb-3 text-sm text-muted">
        {favorites ? "즐겨찾기한 항목이 없어요." : "즐겨찾기를 불러오고 있어요."}
      </p>
    {/if}
  </Card>
  <Card title="카테고리">
    {#snippet action()}
      <TextButton
        size="sm"
        icon={IconAdd}
        onclick={() => categoryOverlays?.openCreateModal("root")}
      >
        새 카테고리
      </TextButton>
    {/snippet}

    {#if categoryInfo?.exists}
      {#if categoryInfo.subCategories.length > 0}
        <Categories
          categories={categoryInfo.subCategories}
          categoryMenuIcon={IconMoreVert}
          onCategoryClick={({ id }) => goto(`/category/${id}`)}
          onCategoryMenuClick={(category) => categoryOverlays?.openMenu(category)}
        />
      {:else}
        <p class="px-4 pt-1 pb-3 text-sm text-muted">카테고리를 만들어 파일을 모아 보세요.</p>
      {/if}
    {/if}
  </Card>
</div>

<CategoryOverlays bind:this={categoryOverlays} />
