<script lang="ts">
  import { getUploadingFiles, type LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import {
    DirectoryEntry,
    DirectoryEntryLabel,
    estimateGridRowHeight,
    FileEntry,
    FileGridEntry,
    FileGridRow,
    FileListHeader,
    splitIntoGridRows,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    getFileViewMode,
    type DirectoryInfo,
    type SubDirectoryInfo,
    type SummarizedFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { ActionEntryButton, RowVirtualizer } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";
  import UploadingFile from "./UploadingFile.svelte";
  import UploadingFileGridEntry from "./UploadingFileGridEntry.svelte";
  import type { SelectedEntry } from "../service.svelte.ts";

  import IconMoreVert from "~icons/material-symbols/more-vert";

  interface Props {
    info: DirectoryInfo;
    onEntryClick: (entry: SelectedEntry) => void;
    onEntryMenuClick: (entry: SelectedEntry) => void;
    onParentClick?: () => void;
    showParentEntry?: boolean;
  }

  let {
    info,
    onEntryClick,
    onEntryMenuClick,
    onParentClick,
    showParentEntry = false,
  }: Props = $props();

  type Entry =
    | { type: "parent" }
    | { type: "directory"; name: string; details: (typeof info.subDirectories)[number] }
    | { type: "file"; name: string; details: (typeof info.files)[number] }
    | { type: "uploading-file"; name: string; details: LiveFileUploadState };

  const toEntry =
    <T extends Exclude<Entry["type"], "parent">>(type: T) =>
    (details: Extract<Entry, { type: T }>["details"]) => ({ type, name: details.name, details });

  const toSelectedEntry = (
    type: SelectedEntry["type"],
    { id, parentId, dataKey, name, isFavorite }: SubDirectoryInfo | SummarizedFileInfo,
  ): SelectedEntry => ({ type, id, parentId, dataKey, name, isFavorite });

  let files = $derived(
    sortEntries([
      ...info.files.map(toEntry("file")),
      ...getUploadingFiles(info.id).map(toEntry("uploading-file")),
    ]),
  );
  let rows = $derived([
    ...(showParentEntry ? ([{ type: "parent" }] as const) : []),
    ...sortEntries(info.subDirectories.map(toEntry("directory"))),
    ...(getFileViewMode() === "grid"
      ? splitIntoGridRows(files).map((files) => ({ type: "files" as const, files }))
      : files),
  ]);

  const getRowKey = (index: number) => {
    const row = rows[index]!;
    switch (row.type) {
      case "parent":
        return row.type;
      case "files":
        return `${row.type}-${index}`;
      default:
        return `${row.type}-${row.details.id}`;
    }
  };
</script>

{#if rows.length > 0}
  {#if files.length > 0}
    <FileListHeader directoryCount={info.subDirectories.length} fileCount={files.length} />
  {/if}
  <RowVirtualizer
    count={rows.length}
    getItemKey={getRowKey}
    estimateItemHeight={(index) => (rows[index]!.type === "files" ? estimateGridRowHeight() : 56)}
    itemGap={4}
    class="pb-18"
  >
    {#snippet item(index)}
      {@const row = rows[index]!}
      {#if row.type === "parent"}
        <ActionEntryButton class="h-14" onclick={onParentClick}>
          <DirectoryEntryLabel type="parent-directory" name=".." />
        </ActionEntryButton>
      {:else if row.type === "directory"}
        {@const selected = toSelectedEntry("directory", row.details)}
        <DirectoryEntry
          info={row.details}
          onclick={() => onEntryClick(selected)}
          action={{ icon: IconMoreVert, onclick: () => onEntryMenuClick(selected) }}
        />
      {:else if row.type === "file"}
        {@const selected = toSelectedEntry("file", row.details)}
        <FileEntry
          info={row.details}
          onclick={() => onEntryClick(selected)}
          action={{ icon: IconMoreVert, onclick: () => onEntryMenuClick(selected) }}
        />
      {:else if row.type === "files"}
        <FileGridRow>
          {#each row.files as file (`${file.type}-${file.details.id}`)}
            {#if file.type === "file"}
              {@const selected = toSelectedEntry("file", file.details)}
              <FileGridEntry
                info={file.details}
                onclick={() => onEntryClick(selected)}
                action={{ icon: IconMoreVert, onclick: () => onEntryMenuClick(selected) }}
              />
            {:else}
              <UploadingFileGridEntry state={file.details} />
            {/if}
          {/each}
        </FileGridRow>
      {:else}
        <UploadingFile state={row.details} />
      {/if}
    {/snippet}
  </RowVirtualizer>
{:else}
  <div class="flex grow items-center justify-center">
    <p class="text-gray-500">폴더가 비어 있어요.</p>
  </div>
{/if}
