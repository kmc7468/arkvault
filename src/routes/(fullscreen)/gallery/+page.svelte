<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { showErrorToast } from "#lib/features/errors.ts";
  import { FileThumbnailButton } from "#lib/features/filesystem/components/index.ts";
  import {
    isMediaFile,
    openFile,
    syncFileInfos,
    type MaybeFileInfo,
    type SummarizedFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { ViewerOverlay } from "#lib/features/viewer/components/index.ts";
  import { FullscreenDiv, RowVirtualizer, TopBar } from "#lib/ui/index.ts";
  import { formatDate, formatDateSortable, SortBy, sortEntries } from "#lib/utils/index.ts";

  let { data } = $props();

  type Row =
    | { type: "header"; label: string }
    | { type: "items"; files: SummarizedFileInfo[]; isLast: boolean };

  const COLUMNS = 4;
  const GAP = 4;
  const HORIZONTAL_PADDING = 32;
  const MAX_WIDTH = 768; // `AdaptiveDiv`

  // Rendered before the response of the server
  let files: MaybeFileInfo[] = $state.raw(untrack(() => data.localFiles));
  let isSyncing = $state(true);
  let rows: Row[] = $derived.by(() => {
    const groups = Map.groupBy(
      files
        .filter((file) => file.exists)
        .filter(isMediaFile)
        .map((file) => ({ ...file, date: file.createdAt ?? file.lastModifiedAt })),
      (file) => formatDateSortable(file.date),
    );
    return Array.from(groups.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .flatMap(([, entries]) => {
        const sortedEntries = sortEntries([...entries], SortBy.DATE_DESC);
        return [
          {
            type: "header",
            label: formatDate(sortedEntries[0]!.date),
          },
          ...Array.from({ length: Math.ceil(sortedEntries.length / COLUMNS) }, (_, i) => {
            const start = i * COLUMNS;
            const end = start + COLUMNS;
            return {
              type: "items" as const,
              files: sortedEntries.slice(start, end),
              isLast: end >= sortedEntries.length,
            };
          }),
        ];
      });
  });

  const getThumbnailSize = () => {
    const width = Math.min(window.innerWidth, MAX_WIDTH) - HORIZONTAL_PADDING;
    return (width - GAP * (COLUMNS - 1)) / COLUMNS;
  };

  let sortedFiles = $derived(rows.flatMap((row) => (row.type === "items" ? row.files : [])));

  onMount(async () => {
    try {
      files = await syncFileInfos(data.localFiles);
    } catch (e) {
      showErrorToast(e, "최신 목록을 불러오지 못했어요.");
    } finally {
      isSyncing = false;
    }
  });
</script>

<svelte:head>
  <title>사진 및 동영상</title>
</svelte:head>

<TopBar title="사진 및 동영상" />
<FullscreenDiv>
  <RowVirtualizer
    count={rows.length}
    estimateItemHeight={(index) =>
      rows[index]!.type === "header" ? 28 : getThumbnailSize() + (rows[index]!.isLast ? 16 : GAP)}
    class="flex grow flex-col"
  >
    {#snippet item(index)}
      {@const row = rows[index]!}
      {#if row.type === "header"}
        <p class="pb-2 text-sm font-medium">{row.label}</p>
      {:else}
        <div class={["grid grid-cols-4 gap-x-1", row.isLast ? "pb-4" : "pb-1"]}>
          {#each row.files as file (file.id)}
            <FileThumbnailButton
              info={file}
              onclick={() => openFile(file.id, sortedFiles, "gallery")}
            />
          {/each}
        </div>
      {/if}
    {/snippet}
    {#snippet placeholder()}
      <div class="flex h-full grow items-center justify-center">
        <p class="text-gray-500">
          {#if isSyncing}
            사진 및 동영상을 불러오고 있어요.
          {:else if files.length === 0}
            업로드된 파일이 없어요.
          {:else}
            사진 또는 동영상이 없어요.
          {/if}
        </p>
      </div>
    {/snippet}
  </RowVirtualizer>
</FullscreenDiv>

<ViewerOverlay />
