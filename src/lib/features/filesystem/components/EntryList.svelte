<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { goto } from "$app/navigation";
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import {
    getFileViewMode,
    openFile,
    sortDirectories,
    sortFiles,
    type Entry,
  } from "#lib/features/filesystem/index.ts";
  import { ActionEntryButton, RowVirtualizer } from "#lib/ui/index.ts";
  import DirectoryEntry from "./DirectoryEntry.svelte";
  import DirectoryEntryLabel from "./DirectoryEntryLabel.svelte";
  import EntryOverlays from "./EntryOverlays.svelte";
  import FileEntry from "./FileEntry.svelte";
  import FileGridEntry from "./FileGridEntry.svelte";
  import FileGridRow, { estimateGridRowHeight, splitIntoGridRows } from "./FileGridRow.svelte";
  import FileListHeader from "./FileListHeader.svelte";
  import UploadingFile from "./UploadingFile.svelte";
  import UploadingFileGridEntry from "./UploadingFileGridEntry.svelte";

  import IconMoreVert from "~icons/material-symbols/more-vert";

  interface Props {
    class?: ClassValue;
    entries: Entry[];
    from?: string; // Only if it isn't the directory of the entries
    headerText?: string;
    onChange?: () => void; // For lists which aren't updated automatically
    onDelete?: (entry: Entry) => void;
    onParentClick?: () => void;
    placeholder?: Snippet;
    showFavorites?: boolean;
    uploadingFiles?: LiveFileUploadState[];
  }

  let {
    class: className,
    entries,
    from,
    headerText,
    onChange,
    onDelete,
    onParentClick,
    placeholder,
    showFavorites = true,
    uploadingFiles = [],
  }: Props = $props();

  let overlays: EntryOverlays | undefined = $state();

  let directories = $derived(
    sortDirectories(entries.filter((entry) => entry.type === "directory")),
  );
  let files = $derived(
    sortFiles([
      ...entries.filter((entry) => entry.type === "file"),
      ...uploadingFiles.map((state) => ({
        type: "uploading-file" as const,
        id: state.id,
        name: state.name,
        state,
      })),
    ]),
  );
  let rows = $derived([
    ...(onParentClick ? [{ type: "parent" as const, id: "parent" }] : []),
    ...directories,
    ...(getFileViewMode() === "grid"
      ? splitIntoGridRows(files).map((files, i) => ({ type: "files" as const, id: i, files }))
      : files),
  ]);

  let defaultHeaderText = $derived(
    [
      ...(directories.length > 0 ? [`폴더 ${directories.length}개`] : []),
      ...(files.length > 0 ? [`파일 ${files.length}개`] : []),
    ].join(", "),
  );

  export const openMenu = (entry: Entry) => overlays?.openMenu(entry);

  const openEntry = async (entry: Entry) => {
    if (entry.type === "directory") {
      await goto(`/directory/${entry.id}${from ? `?from=${from}` : ""}`);
    } else {
      await openFile(
        entry.id,
        files.filter((file) => file.type === "file"),
        from,
      );
    }
  };

  const getAction = (entry: Entry) => ({
    icon: IconMoreVert,
    label: "더보기",
    onclick: () => openMenu(entry),
  });
</script>

{#if directories.length + files.length > 0}
  <FileListHeader text={headerText ?? defaultHeaderText} showViewMode={files.length > 0} />
{/if}
{#if rows.length > 0}
  <RowVirtualizer
    count={rows.length}
    getItemKey={(index) => `${rows[index]!.type}-${rows[index]!.id}`}
    estimateItemHeight={(index) => (rows[index]!.type === "files" ? estimateGridRowHeight() : 64)}
    class={className}
  >
    {#snippet item(index)}
      {@const row = rows[index]!}
      {#if row.type === "parent"}
        <ActionEntryButton onclick={onParentClick}>
          <DirectoryEntryLabel type="parent-directory" name=".." />
        </ActionEntryButton>
      {:else if row.type === "directory"}
        <DirectoryEntry
          info={row}
          onclick={() => openEntry(row)}
          action={getAction(row)}
          showFavorite={showFavorites}
        />
      {:else if row.type === "file"}
        <FileEntry
          info={row}
          onclick={() => openEntry(row)}
          action={getAction(row)}
          showFavorite={showFavorites}
        />
      {:else if row.type === "files"}
        <FileGridRow>
          {#each row.files as file (`${file.type}-${file.id}`)}
            {#if file.type === "file"}
              <FileGridEntry
                info={file}
                onclick={() => openEntry(file)}
                showFavorite={showFavorites}
              />
            {:else}
              <UploadingFileGridEntry state={file.state} />
            {/if}
          {/each}
        </FileGridRow>
      {:else}
        <UploadingFile state={row.state} />
      {/if}
    {/snippet}
  </RowVirtualizer>
{/if}
{#if directories.length + files.length === 0}
  {@render placeholder?.()}
{/if}

<EntryOverlays bind:this={overlays} {onChange} {onDelete} />
