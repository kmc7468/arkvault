<script lang="ts">
  import type { Snapshot } from "@sveltejs/kit";
  import superjson, { type SuperJSONResult } from "superjson";
  import { untrack } from "svelte";
  import { slide } from "svelte/transition";
  import { goto } from "$app/navigation";
  import { showErrorToast } from "#lib/features/errors.ts";
  import {
    DirectoryEntry,
    estimateGridRowHeight,
    FileEntry,
    FileGridEntry,
    FileGridRow,
    FileViewModeButton,
    splitIntoGridRows,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    getDirectoryInfo,
    getFileViewMode,
    openFile,
    type LocalCategoryInfo,
    type MaybeDirectoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { search, type SearchFilter, type SearchResult } from "#lib/features/search/index.ts";
  import { ViewerOverlay } from "#lib/features/viewer/components/index.ts";
  import { Chip, FullscreenDiv, RowVirtualizer } from "#lib/ui/index.ts";
  import { searchString, sortEntries } from "#lib/utils/index.ts";
  import SearchBar from "./SearchBar.svelte";
  import SelectCategoryBottomSheet from "./SelectCategoryBottomSheet.svelte";

  let { data } = $props();

  interface SearchFilters {
    name: string;
    includeImages: boolean;
    includeVideos: boolean;
    includeDirectories: boolean;
    searchInFavorites: boolean;
    searchInDirectory: boolean;
    categories: SearchFilter["categories"];
  }

  let directoryInfo: MaybeDirectoryInfo | undefined = $state();

  let filters: SearchFilters = $state({
    name: "",
    includeImages: false,
    includeVideos: false,
    includeDirectories: false,
    searchInDirectory: false,
    searchInFavorites: false,
    categories: [],
  });
  let hasCategoryFilter = $derived(filters.categories.length > 0);
  let hasAnyFilter = $derived(
    hasCategoryFilter ||
      filters.includeImages ||
      filters.includeVideos ||
      filters.includeDirectories ||
      filters.name.trim().length > 0,
  );

  let isRestoredFromSnapshot = $state(false);
  let serverResult: SearchResult | undefined = $state();
  let result = $derived.by(() => {
    if (!serverResult) return [];

    const nameFilter = filters.name.trim();
    const hasTypeFilter =
      filters.includeImages || filters.includeVideos || filters.includeDirectories;

    const directories =
      !hasTypeFilter || filters.includeDirectories
        ? serverResult.directories.map((directory) => ({
            type: "directory" as const,
            ...directory,
          }))
        : [];
    const files =
      !hasTypeFilter || filters.includeImages || filters.includeVideos
        ? serverResult.files
            .filter(
              ({ contentType }) =>
                !hasTypeFilter ||
                (filters.includeImages && contentType.startsWith("image/")) ||
                (filters.includeVideos && contentType.startsWith("video/")),
            )
            .map((file) => ({
              type: "file" as const,
              ...file,
            }))
        : [];

    return sortEntries(
      [...directories, ...files].filter(
        (entry) => !nameFilter || searchString(entry.name, nameFilter),
      ),
    );
  });

  let resultFiles = $derived(result.filter((entry) => entry.type === "file"));
  let rows = $derived(
    getFileViewMode() === "grid"
      ? [
          ...result.filter((entry) => entry.type === "directory"),
          ...splitIntoGridRows(resultFiles).map((files) => ({ type: "files" as const, files })),
        ]
      : result,
  );

  let isSelectCategoryBottomSheetOpen = $state(false);
  let categorySelectMode: "include" | "exclude" = $state("include");

  const openSelectCategoryBottomSheet = (mode: "include" | "exclude") => {
    categorySelectMode = mode;
    isSelectCategoryBottomSheetOpen = true;
  };

  const addCategoryFilter = (category: LocalCategoryInfo) => {
    if (!filters.categories.some(({ info }) => info.id === category.id)) {
      filters.categories.push({
        info: category,
        type: categorySelectMode,
      });
      isSelectCategoryBottomSheetOpen = false;
    }
  };

  export const snapshot: Snapshot<{
    filters: SearchFilters;
    serverResult: SuperJSONResult;
  }> = {
    capture() {
      return { filters, serverResult: superjson.serialize(serverResult) };
    },
    restore(value) {
      filters = value.filters;
      serverResult = superjson.deserialize(value.serverResult, { inPlace: true });
      isRestoredFromSnapshot = true;
    },
  };

  $effect.pre(() => {
    if (data.directoryId) {
      const applyDirectoryInfo = (res: MaybeDirectoryInfo) => {
        directoryInfo = res;
        filters.searchInDirectory = res.exists;
      };

      // Apply synchronously if cached, not to overwrite the restored snapshot
      const res = getDirectoryInfo(data.directoryId);
      if (res instanceof Promise) {
        res.then(applyDirectoryInfo).catch(() => {});
      } else {
        applyDirectoryInfo(res);
      }
    } else {
      directoryInfo = undefined;
      filters.searchInDirectory = false;
    }
  });

  $effect.pre(() => {
    filters.searchInFavorites = data.fromFavorites;
  });

  $effect(() => {
    // Svelte sucks
    hasAnyFilter;
    filters.searchInDirectory;
    filters.searchInFavorites;
    filters.categories.length;

    if (untrack(() => isRestoredFromSnapshot)) {
      isRestoredFromSnapshot = false;
      return;
    }

    if (hasAnyFilter) {
      search({
        ancestorId: filters.searchInDirectory ? data.directoryId! : "root",
        inFavorites: filters.searchInFavorites,
        categories: filters.categories,
      })
        .then((res) => {
          serverResult = res;
        })
        .catch((e) => showErrorToast(e, "검색하지 못했어요."));
    }
  });
</script>

<svelte:head>
  <title>검색</title>
</svelte:head>

<SearchBar bind:value={filters.name} />
<FullscreenDiv class="bg-gray-100 px-0!">
  <div class="flex grow flex-col space-y-4">
    <div class="space-y-2 bg-white p-4 pt-0!">
      <div class="space-y-3">
        <div class="flex flex-wrap gap-2">
          <Chip bind:selected={filters.includeImages}>사진</Chip>
          <Chip bind:selected={filters.includeVideos}>동영상</Chip>
          {#if !hasCategoryFilter}
            <Chip bind:selected={filters.includeDirectories}>폴더</Chip>
          {/if}
          <Chip bind:selected={filters.searchInFavorites}>즐겨찾기</Chip>
          {#if directoryInfo?.exists}
            <Chip bind:selected={filters.searchInDirectory}>
              위치: {directoryInfo.name}
            </Chip>
          {/if}
        </div>
        {#if !filters.includeDirectories}
          <div class="space-y-2" transition:slide={{ duration: 300 }}>
            <p class="text-sm font-medium text-gray-600">카테고리</p>
            <div class="flex flex-wrap gap-2">
              {#each filters.categories as { info, type }, i (info.id)}
                <Chip
                  selected
                  removable
                  onclick={() => {}}
                  onRemoveClick={() => filters.categories.splice(i, 1)}
                >
                  {#if type === "include"}
                    포함:
                  {:else}
                    제외:
                  {/if}
                  {info.name}
                </Chip>
              {/each}
              <Chip onclick={() => openSelectCategoryBottomSheet("include")}>+ 포함</Chip>
              <Chip onclick={() => openSelectCategoryBottomSheet("exclude")}>- 제외</Chip>
            </div>
          </div>
        {/if}
      </div>
    </div>
    {#if hasAnyFilter}
      <div class="flex grow flex-col space-y-2 bg-white p-4">
        <div class="flex items-center justify-between">
          <p class="text-lg font-bold text-gray-800">
            검색 결과
            {#if result.length > 0}
              {" "}({result.length}개)
            {/if}
          </p>
          {#if resultFiles.length > 0}
            <FileViewModeButton />
          {/if}
        </div>
        {#if result.length > 0}
          <RowVirtualizer
            count={rows.length}
            getItemKey={(index) => {
              const row = rows[index]!;
              return `${row.type}-${row.type === "files" ? index : row.id}`;
            }}
            estimateItemHeight={(index) =>
              rows[index]!.type === "files" ? estimateGridRowHeight() : 56}
            itemGap={4}
          >
            {#snippet item(index)}
              {@const row = rows[index]!}
              {#if row.type === "directory"}
                <DirectoryEntry
                  info={row}
                  onclick={() => goto(`/directory/${row.id}?from=search`)}
                />
              {:else if row.type === "file"}
                <FileEntry info={row} onclick={() => openFile(row.id, resultFiles, "search")} />
              {:else}
                <FileGridRow>
                  {#each row.files as file (file.id)}
                    <FileGridEntry
                      info={file}
                      onclick={() => openFile(file.id, resultFiles, "search")}
                    />
                  {/each}
                </FileGridRow>
              {/if}
            {/snippet}
          </RowVirtualizer>
        {:else}
          <div class="flex grow items-center justify-center py-8">
            <p class="text-gray-500">검색 결과가 없어요.</p>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</FullscreenDiv>

<SelectCategoryBottomSheet
  bind:isOpen={isSelectCategoryBottomSheetOpen}
  mode={categorySelectMode}
  onSelectCategoryClick={addCategoryFilter}
/>

<ViewerOverlay />
