<script lang="ts">
  import {
    clearDownloadedFiles,
    clearUploadedFiles,
    getFileDownloadStates,
    getFileUploadStates,
    getUploadingFiles,
    type FileDownloadState,
    type FileUploadState,
  } from "#lib/client/transfer/index.ts";
  import {
    clearFailedFileCachings,
    getCachingFiles,
    getFileCachingStates,
    type FileCachingState,
  } from "#lib/features/filesystem/index.ts";
  import { RowVirtualizer, TopBar } from "#lib/ui/index.ts";
  import DownloadRow from "./DownloadRow.svelte";
  import UploadRow from "./UploadRow.svelte";

  type Item =
    | { type: "upload"; state: FileUploadState }
    | { type: "download"; state: FileDownloadState }
    | { type: "cache"; state: FileCachingState };

  let transfers = $derived({
    uploads: getFileUploadStates().map((state): Item => ({ type: "upload", state })),
    downloads: getFileDownloadStates().map((state): Item => ({ type: "download", state })),
    cachings: getFileCachingStates().map((state): Item => ({ type: "cache", state })),
  });

  const isFailed = ({ state }: Item) => state.status === "error";
  const isCompleted = ({ state }: Item) =>
    state.status === "uploaded" || state.status === "completed";
  const isActive = (item: Item) => !isFailed(item) && !isCompleted(item);

  let sections = $derived.by(() => {
    const { uploads, downloads, cachings } = transfers;
    const activeDownloads = downloads.filter(isActive);
    return [
      { title: "업로드하지 못했어요", items: uploads.filter(isFailed) },
      { title: "다운로드하지 못했어요", items: downloads.filter(isFailed) },
      { title: "앱에 보관하지 못했어요", items: cachings.filter(isFailed) },
      { title: `업로드 ${getUploadingFiles().length}개`, items: uploads.filter(isActive) },
      { title: `다운로드 ${activeDownloads.length}개`, items: activeDownloads },
      { title: `앱에 보관 ${getCachingFiles().length}개`, items: cachings.filter(isActive) },
      { title: "완료", items: [...uploads, ...downloads].filter(isCompleted) },
    ].filter(({ items }) => items.length > 0);
  });

  // Cards are split into rows, as there can be a lot of files
  let rows = $derived(
    sections.flatMap(({ title, items }) => [
      { type: "header" as const, title },
      ...items.map((item, i) => ({ type: "item" as const, item, isLast: i === items.length - 1 })),
    ]),
  );

  $effect(() => () => {
    clearUploadedFiles();
    clearDownloadedFiles();
    clearFailedFileCachings();
  });
</script>

<svelte:head>
  <title>전송</title>
</svelte:head>

<TopBar title="전송" />
<div class="flex grow flex-col" data-screen="sunken">
  <RowVirtualizer
    count={rows.length}
    estimateItemHeight={(index) => (rows[index]!.type === "header" ? 52 : 64)}
    class="flex grow flex-col"
  >
    {#snippet item(index)}
      {@const row = rows[index]!}
      {#if row.type === "header"}
        <h2
          class="mx-3 flex h-13 items-center rounded-t-3xl bg-card px-4 pt-2 text-lg font-semibold"
        >
          {row.title}
        </h2>
      {:else}
        <div class={row.isLast ? "pb-3" : undefined}>
          <div class={["mx-3 bg-card pr-5 pl-4", row.isLast && "rounded-b-3xl pb-2"]}>
            <div class="flex min-h-16 items-center *:grow">
              {#if row.item.type === "upload"}
                <UploadRow state={row.item.state} />
              {:else}
                <DownloadRow state={row.item.state} />
              {/if}
            </div>
          </div>
        </div>
      {/if}
    {/snippet}
    {#snippet placeholder()}
      <div class="flex grow items-center justify-center">
        <p class="text-muted">전송 중인 파일이 없어요.</p>
      </div>
    {/snippet}
  </RowVirtualizer>
</div>
