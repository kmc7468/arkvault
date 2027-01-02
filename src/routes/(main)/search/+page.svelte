<script lang="ts">
  import type { Snapshot } from "@sveltejs/kit";
  import superjson, { type SuperJSONResult } from "superjson";
  import { untrack } from "svelte";
  import { slide } from "svelte/transition";
  import { showErrorToast } from "#lib/features/errors.ts";
  import { EntryList } from "#lib/features/filesystem/components/index.ts";
  import {
    getDirectoryInfo,
    type LocalCategoryInfo,
    type MaybeDirectoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { search, type SearchFilter, type SearchResult } from "#lib/features/search/index.ts";
  import { Chip, EmptyState, SearchInput } from "#lib/ui/index.ts";
  import { searchString } from "#lib/utils/index.ts";
  import TabTopBar from "../TabTopBar.svelte";

  import SelectCategoryBottomSheet from "./SelectCategoryBottomSheet.svelte";

  import IconSearchOff from "~icons/material-symbols/search-off-rounded";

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

    return [...directories, ...files].filter(
      (entry) => !nameFilter || searchString(entry.name, nameFilter),
    );
  });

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

  let requestCount = 0;

  const runSearch = async () => {
    const requestId = ++requestCount;
    try {
      const res = await search({
        ancestorId: filters.searchInDirectory ? data.directoryId! : "root",
        inFavorites: filters.searchInFavorites,
        categories: filters.categories,
      });
      if (requestId === requestCount) {
        serverResult = res;
      }
    } catch (e) {
      showErrorToast(e, "검색하지 못했어요.");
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
      void untrack(runSearch);
    }
  });
</script>

<svelte:head>
  <title>검색</title>
</svelte:head>

<TabTopBar title="검색" />
<SearchInput
  bind:value={filters.name}
  label="검색어"
  placeholder="이름이나 초성으로 찾기"
  class="mx-3"
/>
<div class="flex grow flex-col">
  <div class="flex grow flex-col space-y-4">
    <div class="px-4 pt-3">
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
            <p class="text-sm font-medium text-muted">카테고리</p>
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
      <EntryList
        entries={result}
        from="search"
        headerText="결과 {result.length}개"
        onChange={() => void runSearch()}
      >
        {#snippet placeholder()}
          <EmptyState icon={IconSearchOff} title="검색 결과가 없어요" />
        {/snippet}
      </EntryList>
    {/if}
  </div>
</div>

<SelectCategoryBottomSheet
  bind:isOpen={isSelectCategoryBottomSheetOpen}
  mode={categorySelectMode}
  onSelectCategoryClick={addCategoryFilter}
/>
