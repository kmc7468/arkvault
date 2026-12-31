<script lang="ts">
  import { onMount } from "svelte";
  import { deleteAllFileThumbnailCaches } from "#lib/client/cache/index.ts";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import type { MaybeFileInfo } from "#lib/features/filesystem/index.ts";
  import { Card, IconLabel, TextButton, showToast } from "#lib/ui/index.ts";
  import {
    clearThumbnailGenerationStatuses,
    getMissingThumbnailFiles,
    getThumbnailGenerationStatus,
    requestThumbnailGeneration,
  } from "./thumbnail.ts";

  import IconImage from "~icons/material-symbols/image-outline-rounded";
  import IconPhotoLibrary from "~icons/material-symbols/photo-library-outline-rounded";

  let missingFiles: MaybeFileInfo[] = $state.raw([]);
  let remainingFiles = $derived(
    missingFiles.flatMap((info) => {
      const status = getThumbnailGenerationStatus(info.id);
      return info.exists && status !== "uploaded" ? [{ info, status }] : [];
    }),
  );
  let generatingCount = $derived(
    remainingFiles.filter(({ status }) => status && status !== "error").length,
  );
  let isFailed = $derived(remainingFiles.some(({ status }) => status === "error"));

  const generateThumbnails = () => {
    remainingFiles.forEach(({ info }) => void requestThumbnailGeneration(info));
  };

  const deleteThumbnailCaches = async () => {
    if (await tryAction(deleteAllFileThumbnailCaches, "썸네일을 지우지 못했어요.")) {
      showToast("저장된 썸네일을 지웠어요.");
    }
  };

  onMount(async () => {
    try {
      missingFiles = await getMissingThumbnailFiles();
    } catch (e) {
      showErrorToast(e, "썸네일이 없는 파일을 불러오지 못했어요.");
    }
  });

  $effect(() => clearThumbnailGenerationStatuses);
</script>

<Card class="py-1!">
  {#if remainingFiles.length > 0}
    <div class="flex min-h-16 items-center gap-x-1 pr-1.5 pl-4">
      <IconLabel icon={IconImage} class="grow">
        썸네일
        {#snippet subtext()}
          {#if generatingCount > 0}
            {generatingCount}개 파일의 썸네일을 만들고 있어요
          {:else if isFailed}
            {remainingFiles.length}개 파일의 썸네일을 만들지 못했어요
          {:else}
            {remainingFiles.length}개 파일에 썸네일이 없어요
          {/if}
        {/snippet}
      </IconLabel>
      {#if generatingCount === 0}
        <TextButton size="sm" onclick={generateThumbnails}>만들기</TextButton>
      {/if}
    </div>
  {/if}
  <div class="flex min-h-16 items-center gap-x-1 pr-1.5 pl-4">
    <IconLabel icon={IconPhotoLibrary} class="grow">
      저장된 썸네일
      {#snippet subtext()}
        지우면 볼 때 다시 받아요
      {/snippet}
    </IconLabel>
    <TextButton size="sm" color="danger" onclick={deleteThumbnailCaches}>지우기</TextButton>
  </div>
</Card>
