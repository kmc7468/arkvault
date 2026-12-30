<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import {
    getFavoriteEntries,
    removeFavorite,
    type FavoriteEntry,
  } from "#lib/features/favorites/index.ts";
  import {
    DirectoryEntry,
    estimateGridRowHeight,
    FileEntry,
    FileGridEntry,
    FileGridRow,
    FileListHeader,
    splitIntoGridRows,
  } from "#lib/features/filesystem/components/index.ts";
  import { getFileViewMode, openFile } from "#lib/features/filesystem/index.ts";
  import { RowVirtualizer, TopBar } from "#lib/ui/index.ts";
  import FavoriteRemoveModal from "./FavoriteRemoveModal.svelte";

  import IconClose from "~icons/material-symbols/close";
  import IconSearch from "~icons/material-symbols/search";

  let entries: FavoriteEntry[] = $state([]);
  let isLoading = $state(true);
  let removingEntry: FavoriteEntry | undefined = $state.raw();
  let isRemoveModalOpen = $state(false);

  let directories = $derived(entries.filter((entry) => entry.type === "directory"));
  let files = $derived(entries.filter((entry) => entry.type === "file"));
  let rows = $derived([
    ...directories,
    ...(getFileViewMode() === "grid"
      ? splitIntoGridRows(files).map((files) => ({ type: "files" as const, files }))
      : files),
  ]);

  let isViewerOpen = $derived(!!page.shallow);

  const loadEntries = async () => {
    try {
      entries = await getFavoriteEntries();
    } catch (e) {
      showErrorToast(e, "즐겨찾기를 불러오지 못했어요.");
    } finally {
      isLoading = false;
    }
  };

  // Favorites can be changed in the viewer
  $effect(() => {
    if (!isViewerOpen || untrack(() => isLoading)) {
      void loadEntries();
    }
  });

  const confirmRemove = (entry: FavoriteEntry) => {
    removingEntry = entry;
    isRemoveModalOpen = true;
  };

  const handleRemove = async () => {
    const entry = removingEntry!;
    const isRemoved = await tryAction(() => removeFavorite(entry), "즐겨찾기를 해제하지 못했어요.");
    if (isRemoved) {
      entries = entries.filter(
        (e) => !(e.type === entry.type && e.details.id === entry.details.id),
      );
    }
    return isRemoved;
  };

  const handleClick = (entry: FavoriteEntry) => {
    if (entry.type === "file") {
      openFile(
        entry.details.id,
        files.map(({ details }) => details),
        "favorite",
      );
    } else {
      goto(`/directory/${entry.details.id}?from=favorite`);
    }
  };
</script>

<svelte:head>
  <title>즐겨찾기</title>
</svelte:head>

<div class="flex h-full flex-col">
  <TopBar title="즐겨찾기" showBackButton={false}>
    <button
      onclick={() => goto("/search?from=favorites")}
      class="w-full rounded-full p-1 text-2xl active:bg-black/4"
    >
      <IconSearch />
    </button>
  </TopBar>
  <div class="flex grow flex-col px-4 pb-4">
    {#if entries.length > 0}
      {#if files.length > 0}
        <FileListHeader directoryCount={directories.length} fileCount={files.length} />
      {/if}
      <RowVirtualizer
        count={rows.length}
        getItemKey={(index) => {
          const row = rows[index]!;
          return `${row.type}-${row.type === "files" ? index : row.details.id}`;
        }}
        estimateItemHeight={(index) =>
          rows[index]!.type === "files" ? estimateGridRowHeight() : 56}
        itemGap={4}
      >
        {#snippet item(index)}
          {@const row = rows[index]!}
          {#if row.type === "directory"}
            <DirectoryEntry
              info={row.details}
              onclick={() => handleClick(row)}
              action={{ icon: IconClose, onclick: () => confirmRemove(row) }}
            />
          {:else if row.type === "file"}
            <FileEntry
              info={row.details}
              onclick={() => handleClick(row)}
              action={{ icon: IconClose, onclick: () => confirmRemove(row) }}
            />
          {:else}
            <FileGridRow>
              {#each row.files as file (file.details.id)}
                <FileGridEntry
                  info={file.details}
                  onclick={() => handleClick(file)}
                  action={{ icon: IconClose, onclick: () => confirmRemove(file) }}
                />
              {/each}
            </FileGridRow>
          {/if}
        {/snippet}
      </RowVirtualizer>
    {:else}
      <div class="flex grow items-center justify-center">
        <p class="text-gray-500">
          {#if isLoading}
            즐겨찾기 목록을 불러오고 있어요.
          {:else}
            즐겨찾기한 항목이 없어요.
          {/if}
        </p>
      </div>
    {/if}
  </div>
</div>

<FavoriteRemoveModal
  bind:isOpen={isRemoveModalOpen}
  entry={removingEntry}
  onRemoveClick={handleRemove}
/>
