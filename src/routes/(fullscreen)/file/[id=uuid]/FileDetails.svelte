<script lang="ts">
  import { untrack } from "svelte";
  import { getFileDownloadState } from "#lib/client/transfer/index.ts";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import {
    CategoryAssignBottomSheet,
    CategoryChips,
    FileMenu,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    getFileStreamUrl,
    saveFile,
    setFavorite,
    type FileInfo,
    type MaybeFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { FullscreenDiv, IconButton, TopBar } from "#lib/ui/index.ts";
  import DownloadStatus from "./DownloadStatus.svelte";

  import IconMoreVert from "~icons/material-symbols/more-vert";

  interface Props {
    directoryId: DirectoryId | undefined;
    info: MaybeFileInfo;
  }

  let { directoryId, info }: Props = $props();

  let downloadState = $derived(getFileDownloadState(info.id));

  let isMenuOpen = $state(false);
  const fileIds = untrack(() => [info.id]);
  let isCategoryOpen = $state(false);
  let isLoadRequested = false;
  let isLoaded = $state(false);

  const downloadFile = () => {
    if (info.exists) {
      saveFile(info);
    }
  };

  const toggleFavorite = () =>
    tryAction(
      () => setFavorite([{ type: "file", ...(info as FileInfo) }], !info.isFavorite),
      "즐겨찾기를 변경하지 못했어요.",
    );

  $effect(() => {
    if (!info.dataKey || isLoadRequested) return;
    isLoadRequested = true;

    const isAlreadyDownloading = !!downloadState;
    getFileStreamUrl(info)
      .then(() => {
        isLoaded = true;
        if (!isAlreadyDownloading) {
          downloadFile();
        }
      })
      .catch((e) => showErrorToast(e, "파일을 불러오지 못했어요."));
  });
</script>

<TopBar title={info.name}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div onclick={(e) => e.stopPropagation()}>
    <IconButton icon={IconMoreVert} label="더보기" onclick={() => (isMenuOpen = !isMenuOpen)} />
    <FileMenu
      bind:isOpen={isMenuOpen}
      {directoryId}
      onDownloadClick={isLoaded ? downloadFile : undefined}
      isFavorite={info.isFavorite}
      onToggleFavorite={toggleFavorite}
    />
  </div>
</TopBar>
<FullscreenDiv>
  <div class="space-y-4 pb-4">
    {#if downloadState}
      <DownloadStatus state={downloadState} />
    {/if}
    <div class="space-y-2">
      <p class="text-lg font-bold">카테고리</p>
      {#if info.exists}
        <CategoryChips file={info} onAddClick={() => (isCategoryOpen = true)} />
      {/if}
    </div>
  </div>
</FullscreenDiv>

<CategoryAssignBottomSheet bind:isOpen={isCategoryOpen} {fileIds} />
