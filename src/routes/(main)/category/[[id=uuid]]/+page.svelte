<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { tryAction } from "#lib/features/errors.ts";
  import {
    estimateGridRowHeight,
    FileEntry,
    FileGridEntry,
    FileGridRow,
    FileViewModeButton,
    SubCategories,
    CategoryCreateModal,
    CategoryRemoveModal,
    splitIntoGridRows,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    createCategory,
    deleteCategory,
    getFileViewMode,
    invalidateCategory,
    openFile,
    renameCategory,
    setCategoryFileRecursive,
    useCategory,
    type CategoryFileInfo,
    type LocalCategoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { CheckBox, OverlayGroup, RowVirtualizer, TopBar } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";
  import CategoryDeleteModal from "./CategoryDeleteModal.svelte";
  import CategoryMenuBottomSheet from "./CategoryMenuBottomSheet.svelte";
  import CategoryRenameModal from "./CategoryRenameModal.svelte";
  import { createContext } from "./service.svelte.ts";

  import IconClose from "~icons/material-symbols/close";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  let { data } = $props();
  let context = createContext();

  const category = useCategory(() => data.id);
  let info = $derived(category.current);

  const overlays = new OverlayGroup<
    "categoryCreate" | "categoryMenu" | "categoryRename" | "categoryDelete" | "fileRemove"
  >();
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
          onclick: () => {
            removingFileId = id;
            overlays.open("fileRemove");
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

{#if info?.id !== "root"}
  <TopBar title={info?.name} />
{/if}
<div class="min-h-full bg-gray-100 pb-[5.5em]">
  {#if info?.exists}
    <div class="space-y-4">
      <div class="space-y-2 bg-white p-4">
        {#if info.id !== "root"}
          <p class="text-lg font-bold text-gray-800">하위 카테고리</p>
        {/if}
        <SubCategories
          {info}
          onSubCategoryClick={({ id }) => goto(`/category/${id}`)}
          onSubCategoryCreateClick={() => overlays.open("categoryCreate")}
          subCategoryCreatePosition="bottom"
          onSubCategoryMenuClick={(subCategory) => {
            context.selectedCategory = subCategory;
            overlays.open("categoryMenu");
          }}
          subCategoryMenuIcon={IconMoreVert}
        />
      </div>
      {#if info.id !== "root"}
        <div class="space-y-2 bg-white p-4">
          <div>
            <p class="text-lg font-bold text-gray-800">
              파일{files.length > 0 ? ` (${files.length}개)` : ""}
            </p>
            <div class="flex items-center justify-between text-gray-700">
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
            estimateItemHeight={() => (isGrid ? estimateGridRowHeight() : 48)}
            itemGap={4}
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
              <p class="text-center text-gray-500">이 카테고리에 추가된 파일이 없어요.</p>
            {/snippet}
          </RowVirtualizer>
        </div>
      {/if}
    </div>
  {/if}
</div>

<CategoryCreateModal
  bind:isOpen={overlays.getter("categoryCreate"), overlays.setter("categoryCreate")}
  onCreateClick={(name: string) =>
    tryAction(() => createCategory(data.id, name), "카테고리를 만들지 못했어요.")}
/>

<CategoryMenuBottomSheet
  bind:isOpen={overlays.getter("categoryMenu"), overlays.setter("categoryMenu")}
  onRenameClick={() => overlays.open("categoryRename")}
  onDeleteClick={() => overlays.open("categoryDelete")}
/>
<CategoryRenameModal
  bind:isOpen={overlays.getter("categoryRename"), overlays.setter("categoryRename")}
  onRenameClick={(newName: string) =>
    tryAction(
      () => renameCategory({ ...context.selectedCategory!, parentId: data.id }, newName),
      "이름을 바꾸지 못했어요.",
    )}
/>
<CategoryDeleteModal
  bind:isOpen={overlays.getter("categoryDelete"), overlays.setter("categoryDelete")}
  onDeleteClick={() =>
    tryAction(
      () => deleteCategory({ ...context.selectedCategory!, parentId: data.id }),
      "카테고리를 삭제하지 못했어요.",
    )}
/>
{#if info?.exists && info.id !== "root" && removingFileId}
  <CategoryRemoveModal
    bind:isOpen={overlays.getter("fileRemove"), overlays.setter("fileRemove")}
    category={info}
    fileId={removingFileId}
  />
{/if}
