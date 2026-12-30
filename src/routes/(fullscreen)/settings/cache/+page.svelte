<script lang="ts">
  import { onMount } from "svelte";
  import { getActiveUserId } from "#lib/client/active-user.ts";
  import {
    FILE_CACHE_LIMITS,
    getFileCacheIndex,
    getFileCacheLimit,
    getFileCacheSize,
    setFileCacheLimit,
    deleteFileCache as doDeleteFileCache,
  } from "#lib/client/cache/index.ts";
  import type { FileCacheIndex } from "#lib/client/storage/indexed-db/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import {
    bulkGetFileInfo,
    cancelFileCaching,
    type MaybeFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { Chip, FullscreenDiv, TopBar } from "#lib/ui/index.ts";
  import { formatFileSize } from "#lib/utils/index.ts";
  import File from "./File.svelte";
  import LimitChangeModal from "./LimitChangeModal.svelte";
  import { formatLimit } from "./service.ts";

  interface FileCache {
    index: FileCacheIndex;
    info: MaybeFileInfo;
  }

  let limit: number | undefined = $state();
  let newLimit: number | undefined = $state();
  let isLimitChangeModalOpen = $state(false);
  let fileCache: FileCache[] | undefined = $state();
  let fileCacheTotalSize = $derived(
    fileCache?.reduce((acc, { index }) => acc + index.size, 0) ?? 0,
  );

  const deleteFileCache = async (fileId: Uuid) => {
    cancelFileCaching(fileId);
    if (await tryAction(() => doDeleteFileCache(fileId), "캐시를 삭제하지 못했어요.")) {
      fileCache = fileCache?.filter(({ index }) => index.fileId !== fileId);
    }
  };

  const loadFileCache = async () => {
    const indexes = await getFileCacheIndex(getActiveUserId());
    const infos = await bulkGetFileInfo(indexes.map(({ fileId }) => fileId));
    fileCache = indexes
      .map((index) => ({ index, info: infos.get(index.fileId)! }))
      .sort((a, b) => a.index.lastRetrievedAt.getTime() - b.index.lastRetrievedAt.getTime());
  };

  const changeLimit = async (newLimit: number) => {
    limit = newLimit; // Can be changed again while deleting caches
    if (await tryAction(() => setFileCacheLimit(newLimit), "용량 제한을 바꾸지 못했어요.")) {
      await tryAction(loadFileCache, "캐시 목록을 불러오지 못했어요.");
    } else {
      limit = await getFileCacheLimit();
    }
  };

  const requestLimitChange = async (value: number) => {
    if ((await getFileCacheSize()) > value) {
      newLimit = value;
      isLimitChangeModalOpen = true;
    } else {
      await changeLimit(value);
    }
  };

  onMount(async () => {
    limit = await getFileCacheLimit();
    await loadFileCache();
  });
</script>

<svelte:head>
  <title>캐시 설정</title>
</svelte:head>

<TopBar title="캐시" />
<FullscreenDiv class="bg-gray-100 px-0!">
  <div class="flex grow flex-col space-y-4">
    <div class="space-y-2 bg-white p-4 pt-0!">
      <p class="text-lg font-bold text-gray-800">용량 제한</p>
      <div class="space-y-4">
        <p class="break-keep text-gray-800">
          제한을 넘으면 읽은 지 오래된 파일의 캐시부터 삭제해요.
        </p>
        <div class="flex flex-wrap gap-2">
          {#each FILE_CACHE_LIMITS as value (value)}
            <Chip selected={value === limit} onclick={() => requestLimitChange(value)}>
              {formatLimit(value)}
            </Chip>
          {/each}
        </div>
      </div>
    </div>
    <div class="flex grow flex-col space-y-2 bg-white p-4">
      <p class="text-lg font-bold text-gray-800">캐시된 파일</p>
      {#if fileCache && fileCache.length > 0}
        <div class="space-y-4">
          <div class="space-y-1 break-keep text-gray-800">
            <p>
              {fileCache.length}개 파일이 캐시되어 {formatFileSize(fileCacheTotalSize)}를 사용하고
              있어요.
            </p>
            <p>캐시를 삭제하더라도 원본 파일은 삭제되지 않아요.</p>
          </div>
          <div class="space-y-2">
            {#each fileCache as { index, info } (info.id)}
              <File {index} {info} onDeleteClick={deleteFileCache} />
            {/each}
          </div>
        </div>
      {:else}
        <div class="flex grow items-center justify-center">
          <p class="text-gray-500">
            {#if fileCache}
              캐시된 파일이 없어요.
            {:else}
              캐시 목록을 불러오고 있어요.
            {/if}
          </p>
        </div>
      {/if}
    </div>
  </div>
</FullscreenDiv>

<LimitChangeModal
  bind:isOpen={isLimitChangeModalOpen}
  limit={newLimit}
  onChangeClick={() => void changeLimit(newLimit!)}
/>
