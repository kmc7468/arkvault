<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { FileThumbnailButton } from "#lib/features/filesystem/components/index.ts";
  import {
    getRecentMediaFileInfos,
    openFile,
    type SummarizedFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { EntryButton } from "#lib/ui/index.ts";

  let mediaFiles: SummarizedFileInfo[] = $state([]);

  onMount(async () => {
    mediaFiles = await getRecentMediaFileInfos(8);
  });
</script>

<svelte:head>
  <title>홈</title>
</svelte:head>

<div class="min-h-full space-y-4 bg-sunken px-4 pt-4 pb-[5.5em]">
  <p class="px-2 text-2xl font-bold">ArkVault</p>
  <div class="overflow-hidden rounded-3xl bg-card pb-2">
    <EntryButton onclick={() => goto("/gallery")}>
      <p class="text-left text-lg font-semibold">사진 및 동영상</p>
    </EntryButton>
    {#if mediaFiles.length > 0}
      <div class="grid grid-cols-4 gap-2 px-4 py-2">
        {#each mediaFiles as file (file.id)}
          <FileThumbnailButton info={file} onclick={({ id }) => openFile(id, mediaFiles, "home")} />
        {/each}
      </div>
    {/if}
  </div>
</div>
