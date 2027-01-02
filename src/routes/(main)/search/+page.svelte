<script lang="ts">
  import type { Snapshot } from "@sveltejs/kit";
  import superjson, { type SuperJSONResult } from "superjson";
  import { untrack } from "svelte";
  import { showErrorToast } from "#lib/features/errors.ts";
  import { EntryList, SelectionTopBar } from "#lib/features/filesystem/components/index.ts";
  import {
    EntrySelection,
    getDirectoryInfo,
    type MaybeDirectoryInfo,
  } from "#lib/features/filesystem/index.ts";
  import { search, type CategoryFilter, type SearchResult } from "#lib/features/search/index.ts";
  import { Chip, EmptyState, SearchInput } from "#lib/ui/index.ts";
  import { searchString } from "#lib/utils/index.ts";
  import TabTopBar from "../TabTopBar.svelte";
  import CategoryFilterBottomSheet from "./CategoryFilterBottomSheet.svelte";

  import IconClose from "~icons/material-symbols/close-rounded";
  import IconFolder from "~icons/material-symbols/folder-rounded";
  import IconKeyboardArrowDown from "~icons/material-symbols/keyboard-arrow-down-rounded";
  import IconSearchOff from "~icons/material-symbols/search-off-rounded";

  let { data } = $props();

  interface SearchFilters {
    name: string;
    includeImages: boolean;
    includeVideos: boolean;
    includeDirectories: boolean;
    searchInFavorites: boolean;
    searchInDirectory: boolean;
    categories: CategoryFilter;
  }

  let directoryInfo: MaybeDirectoryInfo | undefined = $state();

  let filters: SearchFilters = $state({
    name: "",
    includeImages: false,
    includeVideos: false,
    includeDirectories: false,
    searchInDirectory: false,
    searchInFavorites: false,
    categories: { included: [], excluded: [] },
  });
  let categoryCount = $derived(
    filters.categories.included.length + filters.categories.excluded.length,
  );
  let hasAnyFilter = $derived(
    categoryCount > 0 ||
      filters.includeImages ||
      filters.includeVideos ||
      filters.includeDirectories ||
      filters.name.trim().length > 0,
  );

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

  const selection = new EntrySelection(() => result);

  let isCategoryFilterOpen = $state(false);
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
      // Displayed until the search is run again, as the keys can't be restored
      serverResult = superjson.deserialize(value.serverResult, { inPlace: true });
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
    void [filters.searchInDirectory, filters.searchInFavorites, filters.categories];
    if (hasAnyFilter) {
      void untrack(runSearch);
    }
  });
</script>

<svelte:head>
  <title>검색</title>
</svelte:head>

{#if selection.isActive}
  <SelectionTopBar {selection} />
{:else}
  <TabTopBar title="검색" />
{/if}
<SearchInput
  bind:value={filters.name}
  label="검색어"
  placeholder="이름이나 초성으로 찾기"
  class="mx-3 mb-3"
/>
<div class="flex grow flex-col">
  <div class="flex flex-wrap gap-2 px-4 pb-1">
    {#if directoryInfo?.exists && filters.searchInDirectory}
      <Chip
        selected
        icon={IconFolder}
        trailingIcon={IconClose}
        onclick={() => (filters.searchInDirectory = false)}
      >
        {directoryInfo.name}
      </Chip>
    {/if}
    <Chip bind:selected={filters.includeImages}>사진</Chip>
    <Chip bind:selected={filters.includeVideos}>동영상</Chip>
    <Chip bind:selected={filters.includeDirectories}>폴더</Chip>
    <Chip bind:selected={filters.searchInFavorites}>즐겨찾기</Chip>
    <Chip
      selected={categoryCount > 0}
      trailingIcon={IconKeyboardArrowDown}
      onclick={() => (isCategoryFilterOpen = true)}
    >
      카테고리{categoryCount > 0 ? ` ${categoryCount}` : ""}
    </Chip>
  </div>
  {#if hasAnyFilter && serverResult}
    <EntryList
      entries={result}
      {selection}
      from="search"
      headerText="결과 {result.length}개"
      onChange={() => void runSearch()}
    >
      {#snippet placeholder()}
        <EmptyState
          icon={IconSearchOff}
          title="검색 결과가 없어요"
          description={filters.includeDirectories && categoryCount > 0
            ? "폴더는 카테고리에 넣을 수 없어요."
            : undefined}
        />
      {/snippet}
    </EntryList>
  {/if}
</div>

<CategoryFilterBottomSheet
  bind:isOpen={isCategoryFilterOpen}
  filter={filters.categories}
  onApply={(categories) => (filters.categories = categories)}
/>
