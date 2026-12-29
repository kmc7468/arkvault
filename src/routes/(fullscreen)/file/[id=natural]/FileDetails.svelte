<script lang="ts">
  import { goto } from "$app/navigation";
  import { saveDecryptedFile } from "#lib/client/service-worker.ts";
  import { getFileDownloadState } from "#lib/client/transfer/index.ts";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import {
    getFileStreamUrl,
    setFileFavorite,
    type FileInfo,
    type MaybeFileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { FullscreenDiv, OverlayGroup, TopBar } from "#lib/ui/index.ts";
  import AddToCategoryBottomSheet from "./AddToCategoryBottomSheet.svelte";
  import CategoryChips from "./CategoryChips.svelte";
  import CategoryRemoveModal from "./CategoryRemoveModal.svelte";
  import DownloadStatus from "./DownloadStatus.svelte";
  import TopBarMenu from "./TopBarMenu.svelte";

  import IconMoreVert from "~icons/material-symbols/more-vert";

  interface Props {
    directoryId: DirectoryId | undefined;
    info: MaybeFileInfo;
  }

  let { directoryId, info }: Props = $props();

  let downloadState = $derived(getFileDownloadState(info.id));

  let isMenuOpen = $state(false);
  const overlays = new OverlayGroup<"addToCategory" | "categoryRemove">();
  let removingCategory: FileInfo["categories"][number] | undefined = $state.raw();
  let isLoadRequested = false;
  let isLoaded = $state(false);

  const saveFile = () => {
    if (info.exists) {
      saveDecryptedFile(info.id, info.name);
    }
  };

  const toggleFavorite = () =>
    tryAction(
      () => setFileFavorite(info as FileInfo, !info.isFavorite),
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
          saveFile();
        }
      })
      .catch((e) => showErrorToast(e, "파일을 불러오지 못했어요."));
  });
</script>

<TopBar title={info.name}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div onclick={(e) => e.stopPropagation()}>
    <button
      onclick={() => (isMenuOpen = !isMenuOpen)}
      class="w-full rounded-full p-1 text-2xl active:bg-black/4"
    >
      <IconMoreVert />
    </button>
    <TopBarMenu
      bind:isOpen={isMenuOpen}
      {directoryId}
      onDownloadClick={isLoaded ? saveFile : undefined}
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
      <CategoryChips
        categories={info.categories ?? []}
        onAddClick={() => overlays.open("addToCategory")}
        onCategoryClick={(id) => goto(`/category/${id}`)}
        onCategoryRemoveClick={(category) => {
          removingCategory = category;
          overlays.open("categoryRemove");
        }}
      />
    </div>
  </div>
</FullscreenDiv>

<AddToCategoryBottomSheet
  bind:isOpen={overlays.getter("addToCategory"), overlays.setter("addToCategory")}
  fileId={info.id}
/>
<CategoryRemoveModal
  bind:isOpen={overlays.getter("categoryRemove"), overlays.setter("categoryRemove")}
  category={removingCategory}
  fileId={info.id}
/>
