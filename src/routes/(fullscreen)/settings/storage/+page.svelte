<script lang="ts">
  import { onMount } from "svelte";
  import { getActiveUserId } from "#lib/client/active-user.ts";
  import {
    FILE_CACHE_LIMITS,
    deleteFileCache as doDeleteFileCache,
    getFileCacheIndex,
    getFileCacheLimit,
    getFileCacheSize,
    setFileCacheLimit,
  } from "#lib/client/cache/index.ts";
  import type { FileCacheIndex } from "#lib/client/storage/indexed-db/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import { EntryOverlays } from "#lib/features/filesystem/components/index.ts";
  import {
    bulkGetFileInfo,
    cancelFileCaching,
    type MaybeFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import {
    Card,
    Chip,
    OverlayGroup,
    ProgressBar,
    RowVirtualizer,
    TextButton,
    TopBar,
  } from "#lib/ui/index.ts";
  import { formatFileSize } from "#lib/utils/index.ts";
  import CachedFile from "./CachedFile.svelte";
  import DeleteAllModal from "./DeleteAllModal.svelte";
  import LimitChangeModal from "./LimitChangeModal.svelte";
  import ThumbnailCard from "./ThumbnailCard.svelte";
  import { formatLimit } from "./service.ts";

  interface FileCache {
    index: FileCacheIndex;
    info: MaybeFileInfo;
  }

  let limit: number | undefined = $state();
  let newLimit: number | undefined = $state();
  let size = $state(0); // Includes the caches of all users, as the limit does
  let fileCache: FileCache[] | undefined = $state.raw();

  let entryOverlays: EntryOverlays | undefined = $state();
  const overlays = new OverlayGroup<"limitChange" | "deleteAll">();

  const loadFileCache = async () => {
    const indexes = await getFileCacheIndex(getActiveUserId());
    const infos = await bulkGetFileInfo(indexes.map(({ fileId }) => fileId));
    fileCache = indexes
      .map((index) => ({ index, info: infos.get(index.fileId)! }))
      .sort((a, b) => a.index.lastRetrievedAt.getTime() - b.index.lastRetrievedAt.getTime());
    size = await getFileCacheSize();
  };

  const deleteFileCache = async (fileId: Uuid) => {
    cancelFileCaching(fileId);
    await doDeleteFileCache(fileId);
    fileCache = fileCache?.filter(({ index }) => index.fileId !== fileId);
    size = await getFileCacheSize();
  };

  const requestFileCacheDeletion = (fileId: Uuid) =>
    tryAction(() => deleteFileCache(fileId), "파일을 앱에서 지우지 못했어요.");

  const deleteAllFileCaches = async () => {
    await tryAction(async () => {
      const fileIds = new Set(fileCache?.map(({ index }) => index.fileId));
      for (const fileId of fileIds) {
        cancelFileCaching(fileId);
        await doDeleteFileCache(fileId);
      }
    }, "파일을 앱에서 지우지 못했어요.");
    await tryAction(loadFileCache, "앱에 보관된 파일을 불러오지 못했어요.");
  };

  const changeLimit = async (newLimit: number) => {
    limit = newLimit; // Can be changed again while deleting caches
    if (await tryAction(() => setFileCacheLimit(newLimit), "용량 제한을 바꾸지 못했어요.")) {
      await tryAction(loadFileCache, "앱에 보관된 파일을 불러오지 못했어요.");
    } else {
      limit = await getFileCacheLimit();
    }
  };

  const requestLimitChange = async (value: number) => {
    if ((await getFileCacheSize()) > value) {
      newLimit = value;
      overlays.open("limitChange");
    } else {
      await changeLimit(value);
    }
  };

  onMount(async () => {
    [limit, size] = await Promise.all([getFileCacheLimit(), getFileCacheSize()]);
    await tryAction(loadFileCache, "앱에 보관된 파일을 불러오지 못했어요.");
  });
</script>

<svelte:head>
  <title>기기 저장공간</title>
</svelte:head>

<TopBar title="기기 저장공간" />
<div class="space-y-3 pb-4" data-screen="sunken">
  <Card class="break-keep">
    <div class="px-4 py-3">
      <p class="text-2xl font-bold">{formatFileSize(size)}</p>
      <p class="text-sm text-muted">
        {#if limit !== undefined && limit !== Infinity}
          {formatLimit(limit)}까지 보관해요.
        {/if}
        지워도 원본은 서버에 남아 있어요.
      </p>
      {#if limit !== undefined && limit !== Infinity}
        <div class="pt-3.5">
          <ProgressBar progress={size / limit} size="md" />
        </div>
      {/if}
    </div>
  </Card>
  <Card title="용량 제한">
    <div class="space-y-3 px-4 pb-2">
      <p class="text-sm break-keep text-muted">넘으면 오래전에 본 파일부터 앱에서 지워요.</p>
      <div class="flex gap-x-2">
        {#each FILE_CACHE_LIMITS as value (value)}
          <Chip
            selected={value === limit}
            onclick={() => requestLimitChange(value)}
            class="h-11! flex-1 justify-center px-0!"
          >
            {formatLimit(value)}
          </Chip>
        {/each}
      </div>
    </div>
  </Card>
  <ThumbnailCard />
  <Card title={fileCache?.length ? `앱에 보관된 파일 ${fileCache.length}개` : "앱에 보관된 파일"}>
    {#snippet action()}
      {#if fileCache?.length}
        <TextButton size="sm" color="danger" onclick={() => overlays.open("deleteAll")}>
          모두 지우기
        </TextButton>
      {/if}
    {/snippet}

    {#if fileCache?.length}
      <RowVirtualizer
        count={fileCache.length}
        getItemKey={(index) => {
          const { fileId, variant } = fileCache![index]!.index;
          return `${fileId}-${variant}`;
        }}
        estimateItemHeight={() => 64}
      >
        {#snippet item(i)}
          {@const { index, info } = fileCache![i]!}
          <CachedFile
            {index}
            {info}
            onDeleteClick={() => requestFileCacheDeletion(index.fileId)}
            onMenuClick={(file) => entryOverlays?.openMenu({ type: "file", ...file })}
          />
        {/snippet}
      </RowVirtualizer>
    {:else}
      <p class="px-4 pt-1 pb-3 text-sm text-muted">
        {fileCache ? "앱에 보관된 파일이 없어요." : "파일을 불러오고 있어요."}
      </p>
    {/if}
  </Card>
</div>

<EntryOverlays
  bind:this={entryOverlays}
  onDelete={(entries) => entries.forEach(({ id }) => void requestFileCacheDeletion(id))}
  onUncacheClick={({ id }) => requestFileCacheDeletion(id)}
/>
<LimitChangeModal
  bind:isOpen={overlays.getter("limitChange"), overlays.setter("limitChange")}
  limit={newLimit}
  onChangeClick={() => void changeLimit(newLimit!)}
/>
<DeleteAllModal
  bind:isOpen={overlays.getter("deleteAll"), overlays.setter("deleteAll")}
  onDeleteClick={() => void deleteAllFileCaches()}
/>
