<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import {
    estimateGridRowHeight,
    FileEntry,
    FileGridEntry,
    FileGridRow,
    FileViewModeButton,
    SubCategories,
    CategoryOverlays,
    CategoryRemoveModal,
    splitIntoGridRows,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    getFileViewMode,
    invalidateCategory,
    openFile,
    setCategoryFileRecursive,
    useCategory,
    type CategoryFileInfo,
    type LocalCategoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { CheckBox, RowVirtualizer, TopBar } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";

  import IconClose from "~icons/material-symbols/close";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  let { data } = $props();

  const category = useCategory(() => data.id);
  let info = $derived(category.current);

  let categoryOverlays: CategoryOverlays | undefined = $state();
  let isFileRemoveModalOpen = $state(false);
  let removingFileId: Uuid | undefined = $state();

  let files = $derived(
    sortEntries(
      info?.files
        ?.map((file) => ({ name: file.name, details: file }))
        .filter(({ details }) => info?.isFileRecursive || !details.isRecursive) ?? [],
    ),
  );

  let isGrid = $derived(getFileViewMode() === "grid");
  let rows = $derived(isGrid ? splitIntoGridRows(files) : files.map((file) => [file]));

  const handleFileClick = ({ id }: CategoryFileInfo) =>
    openFile(
      id,
      files.map(({ details }) => details),
      "category",
    );

  const getFileAction = ({ id, isRecursive }: CategoryFileInfo) =>
    !isRecursive
      ? {
          icon: IconClose,
          label: "카테고리에서 제거",
          onclick: () => {
            removingFileId = id;
            isFileRemoveModalOpen = true;
          },
        }
      : undefined;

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
        <p class="text-lg font-semibold">파일{files.length > 0 ? ` (${files.length}개)` : ""}</p>
        <div class="flex items-center justify-between">
          <CheckBox
            bind:checked={
              () => info.isFileRecursive,
              (value) => setCategoryFileRecursive(info as LocalCategoryInfo, value)
            }
          >
            <p class="text-sm font-medium">하위 카테고리의 파일</p>
          </CheckBox>
          <FileViewModeButton />
        </div>
      </div>
      <RowVirtualizer
        count={rows.length}
        getItemKey={(index) => (isGrid ? index : rows[index]![0]!.details.id)}
        estimateItemHeight={() => (isGrid ? estimateGridRowHeight() : 64)}
      >
        {#snippet item(index)}
          {@const row = rows[index]!}
          {#if isGrid}
            <FileGridRow>
              {#each row as { details } (details.id)}
                <FileGridEntry
                  info={details}
                  onclick={() => handleFileClick(details)}
                  action={getFileAction(details)}
                />
              {/each}
            </FileGridRow>
          {:else}
            {@const { details } = row[0]!}
            <FileEntry
              info={details}
              onclick={() => handleFileClick(details)}
              action={getFileAction(details)}
            />
          {/if}
        {/snippet}
        {#snippet placeholder()}
          <p class="text-center text-muted">이 카테고리에 추가된 파일이 없어요.</p>
        {/snippet}
      </RowVirtualizer>
    </div>
  </div>
{/if}

<CategoryOverlays bind:this={categoryOverlays} parentId={data.id} />
{#if info?.exists && info.id !== "root" && removingFileId}
  <CategoryRemoveModal
    bind:isOpen={isFileRemoveModalOpen}
    category={info}
    fileId={removingFileId}
  />
{/if}
