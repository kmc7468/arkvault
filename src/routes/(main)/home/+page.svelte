<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { FileThumbnailButton } from "#lib/features/filesystem/components/index.ts";
  import {
    getRecentMediaFileInfos,
    openFile,
    type SummarizedFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { Card, TextButton } from "#lib/ui/index.ts";
  import TabTopBar from "../TabTopBar.svelte";

  let mediaFiles: SummarizedFileInfo[] = $state([]);

  onMount(async () => {
    mediaFiles = await getRecentMediaFileInfos(8);
  });
</script>

<svelte:head>
  <title>홈</title>
</svelte:head>

<TabTopBar title="홈" />
<div data-screen="sunken">
  <Card title="최근 사진과 동영상">
    {#snippet action()}
      <TextButton size="sm" onclick={() => goto("/photos")}>모두 보기</TextButton>
    {/snippet}

    {#if mediaFiles.length > 0}
      <div class="grid grid-cols-4 gap-2 px-4 pt-1 pb-2">
        {#each mediaFiles as file (file.id)}
          <FileThumbnailButton info={file} onclick={({ id }) => openFile(id, mediaFiles, "home")} />
        {/each}
      </div>
    {:else}
      <p class="px-4 pt-1 pb-3 text-sm text-muted">사진이나 동영상이 없어요.</p>
    {/if}
  </Card>
</div>
