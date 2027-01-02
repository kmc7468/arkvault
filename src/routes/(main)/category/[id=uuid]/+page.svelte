<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import {
    CategoryOverlays,
    EntryList,
    SubCategories,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    invalidateCategory,
    setCategoryFileRecursive,
    useCategory,
    type LocalCategoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { CheckBox, TopBar } from "#lib/ui/index.ts";

  import IconMoreVert from "~icons/material-symbols/more-vert";

  let { data } = $props();

  const category = useCategory(() => data.id);
  let info = $derived(category.current);

  let categoryOverlays: CategoryOverlays | undefined = $state();

  let files = $derived(
    info?.files?.filter(({ isRecursive }) => info.isFileRecursive || !isRecursive) ?? [],
  );

  let isViewerOpen = $derived(!!page.shallow);

  // Files can be changed in the viewer
  $effect(() => {
    if (!isViewerOpen) return;

    const { id } = data;
    return () => invalidateCategory(id);
  });
</script>

<svelte:head>
  <title>카테고리</title>
</svelte:head>

<TopBar title={info?.name} />
{#if info?.exists && info.id !== "root"}
  <div class="space-y-4">
    <div>
      <p class="px-4 pb-1 text-lg font-semibold">하위 카테고리</p>
      <SubCategories
        {info}
        onSubCategoryClick={({ id }) => goto(`/category/${id}`)}
        onSubCategoryCreateClick={() => categoryOverlays?.openCreateModal()}
        subCategoryCreatePosition="bottom"
        onSubCategoryMenuClick={(subCategory) => categoryOverlays?.openMenu(subCategory)}
        subCategoryMenuIcon={IconMoreVert}
      />
    </div>
    <div>
      <div class="pr-1.5 pl-4">
        <CheckBox
          bind:checked={
            () => info.isFileRecursive,
            (value) => setCategoryFileRecursive(info as LocalCategoryInfo, value)
          }
        >
          <p class="text-sm font-medium">하위 카테고리의 파일</p>
        </CheckBox>
      </div>
      <EntryList
        entries={files.map((file) => ({ type: "file" as const, ...file }))}
        from="category"
        onChange={() => invalidateCategory(data.id)}
      >
        {#snippet placeholder()}
          <p class="text-center text-muted">이 카테고리에 추가된 파일이 없어요.</p>
        {/snippet}
      </EntryList>
    </div>
  </div>
{/if}

<CategoryOverlays bind:this={categoryOverlays} parentId={data.id} />
