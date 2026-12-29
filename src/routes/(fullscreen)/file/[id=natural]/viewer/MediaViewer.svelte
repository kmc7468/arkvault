<script lang="ts">
  import { tick, untrack } from "svelte";
  import { fade, fly } from "svelte/transition";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getFileDownloadState } from "#lib/client/transfer/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import { CategoryCreateModal } from "#lib/features/filesystem/components/index.ts";
  import {
    cancelRendition,
    createCategory,
    getRenditionState,
    setFileFavorite,
    uploadFileThumbnail,
    useFile,
    type FileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { DragToClose, OverlayGroup, showToast } from "#lib/ui/index.ts";
  import { formatDateTime } from "#lib/utils/index.ts";
  import CategoryRemoveModal from "../CategoryRemoveModal.svelte";
  import DownloadStatus from "../DownloadStatus.svelte";
  import TopBarMenu from "../TopBarMenu.svelte";
  import Filmstrip from "./Filmstrip.svelte";
  import InfoPanel from "./InfoPanel.svelte";
  import RenditionStatus from "./RenditionStatus.svelte";
  import Slide from "./Slide.svelte";
  import ThumbnailBottomSheet from "./ThumbnailBottomSheet.svelte";
  import type { SlideActions } from "./types.ts";

  import IconArrowBack from "~icons/material-symbols/arrow-back";
  import IconCloudDownload from "~icons/material-symbols/cloud-download";
  import IconFavorite from "~icons/material-symbols/favorite";
  import IconFavoriteOutline from "~icons/material-symbols/favorite-outline";
  import IconInfoOutline from "~icons/material-symbols/info-outline";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  interface Props {
    fileIds: number[];
    getDirectoryId: (parentId: DirectoryId | undefined) => DirectoryId | undefined;
    id: number;
  }

  let { fileIds, getDirectoryId, id }: Props = $props();

  const RENDERED_SLIDES = 2; // On each side
  const URL_UPDATE_DELAY = 300;

  let pagerElement: HTMLElement | undefined = $state();
  let index = $state(untrack(() => fileIds.indexOf(id)));
  let currentId = $derived(fileIds[index]!);
  let slides = $derived(
    fileIds
      .slice(Math.max(0, index - RENDERED_SLIDES), index + RENDERED_SLIDES + 1)
      .map((id, i) => ({ id, index: Math.max(0, index - RENDERED_SLIDES) + i })),
  );
  let settledId: number | undefined = $state();

  const file = useFile(() => currentId);
  let info = $derived(file.current?.id === currentId ? file.current : undefined); // May be stale
  let downloadState = $derived(getFileDownloadState(currentId));
  let renditionState = $derived(getRenditionState(currentId));

  let isChromeVisible = $state(true);
  let isInfoOpen = $state(false);
  let isMenuOpen = $state(false);
  let footerHeight = $state(0);
  let dragOffset = $state(0);
  let isDragging = $state(false);
  const overlays = new OverlayGroup<"categoryCreate" | "categoryRemove" | "thumbnail">();

  let isPickingCategory = $state(false);
  let parentCategoryId: CategoryId = $state("root");
  let removingCategory: FileInfo["categories"][number] | undefined = $state.raw();
  const infoDrag = new DragToClose(() => (isInfoOpen = false));

  let reportedActions: { id: number; actions: SlideActions } | undefined = $state.raw();
  // The next slide may not be loaded yet
  let slideActions = $derived(
    reportedActions?.id === currentId ? reportedActions.actions : undefined,
  );
  let newThumbnail: { blob: Blob; url: string } | undefined = $state.raw();

  let directoryId = $derived(getDirectoryId(info?.parentId));
  let hasMenu = $derived(
    !!(directoryId || slideActions?.onThumbnailClick || slideActions?.onConvertClick),
  );

  const handleScroll = () => {
    const { scrollLeft, clientWidth } = pagerElement!;
    const newIndex = Math.round(scrollLeft / clientWidth);
    index = Math.min(Math.max(newIndex, 0), fileIds.length - 1);
  };

  const scrollToSlide = (index: number) => {
    pagerElement?.scrollTo({ left: index * pagerElement.clientWidth, behavior: "instant" });
  };

  const selectFile = async (newIndex: number) => {
    index = newIndex;
    await tick(); // Only rendered slides can be snapped to
    scrollToSlide(newIndex);
  };

  const handleSwipeDown = (offset: number) => {
    if (isInfoOpen) {
      isInfoOpen = false;
    } else if (history.length > 1) {
      // Until the previous page is loaded
      if (["gallery", "home"].includes(page.url.searchParams.get("from") ?? "")) {
        isDragging = true;
        dragOffset = offset; // Shrinks from here
      } else {
        dragOffset = window.innerHeight;
      }
      history.back();
    }
  };

  const handleTap = () => {
    if (isInfoOpen) {
      isInfoOpen = false;
    } else {
      isChromeVisible = !isChromeVisible;
    }
  };

  const toggleFavorite = () =>
    tryAction(
      () => setFileFavorite(info as FileInfo, !info?.isFavorite),
      "즐겨찾기를 변경하지 못했어요.",
    );

  const previewThumbnail = (blob: Blob) => {
    newThumbnail = { blob, url: URL.createObjectURL(blob) };
    overlays.open("thumbnail");
  };

  const updateThumbnail = async () => {
    overlays.close();
    if (
      await tryAction(
        () => uploadFileThumbnail(currentId, newThumbnail!.blob, info!.dataKey!),
        "썸네일을 설정하지 못했어요.",
      )
    ) {
      showToast("썸네일을 설정했어요.");
    }
  };

  $effect(() => {
    void currentId;
    void isInfoOpen;
    isPickingCategory = false;
  });

  $effect(() => {
    if (currentId === id) return;

    const timeout = setTimeout(() => {
      // The back button always returns to the list
      void goto(`/file/${currentId}${page.url.search}`, {
        replace: true,
        reset: false,
      });
    }, URL_UPDATE_DELAY);
    return () => clearTimeout(timeout);
  });

  $effect(() => {
    const url = newThumbnail?.url;
    return () => url && URL.revokeObjectURL(url);
  });
</script>

<!-- The initial position, and that after the screen is rotated -->
<svelte:window onresize={() => scrollToSlide(index)} />

<svelte:head>
  <meta name="theme-color" content="#000000" />
</svelte:head>

<div class="fixed inset-0 z-0 overflow-hidden bg-black text-white select-none">
  <div
    bind:this={pagerElement}
    {@attach () => untrack(() => scrollToSlide(index))}
    onscroll={handleScroll}
    style:translate="0 {dragOffset}px"
    class={[
      "relative w-full snap-x snap-mandatory scrollbar-none overflow-x-auto overflow-y-hidden overscroll-none",
      !isDragging && "transition-[height,translate] duration-200",
      isInfoOpen ? "h-[55%]" : "h-full",
    ]}
    data-viewer-pager
  >
    <div class="h-full" style:width="{fileIds.length * 100}vw"></div>
    {#each slides as slide (slide.id)}
      <div
        class="absolute inset-y-0 w-screen snap-center snap-always"
        style:left="{slide.index * 100}vw"
        data-viewer-slide={slide.id}
      >
        <Slide
          id={slide.id}
          isActive={slide.id === currentId}
          isNear={Math.abs(slide.index - index) <= 1}
          isPreloadable={settledId === currentId}
          isChromeVisible={isChromeVisible || isInfoOpen}
          {isInfoOpen}
          onActionsChange={(actions) => (reportedActions = { id: slide.id, actions })}
          {footerHeight}
          onDragDown={(offset) => {
            if (isInfoOpen) return;
            isDragging = true;
            dragOffset = offset;
          }}
          onDragEnd={() => {
            isDragging = false;
            dragOffset = 0;
          }}
          onPlayingChange={(isPlaying) => (isChromeVisible = !isPlaying)}
          onSceneCapture={previewThumbnail}
          onSettled={() => (settledId = slide.id)}
          onSwipeDown={handleSwipeDown}
          onSwipeUp={() => (isInfoOpen = true)}
          onTap={handleTap}
        />
      </div>
    {/each}
  </div>

  {#if isChromeVisible || isInfoOpen}
    <div
      class="absolute inset-x-0 top-0 flex items-center justify-between gap-x-2 bg-linear-to-b from-black/60 to-transparent px-2 pt-3 pb-6"
      style:view-transition-name="viewer-header"
      transition:fade={{ duration: 150 }}
      data-viewer-header
    >
      <button
        onclick={() => history.back()}
        class="w-[2.3rem] shrink-0 rounded-full p-1 text-2xl active:bg-white/20"
      >
        <IconArrowBack />
      </button>
      <p class="grow truncate text-center font-semibold">
        {info?.exists ? formatDateTime(info.createdAt ?? info.lastModifiedAt) : ""}
      </p>
      <div class="w-[2.3rem] shrink-0">
        {#if hasMenu}
          <button
            onclick={(e) => {
              e.stopPropagation(); // The menu is closed by clicks on the window
              isMenuOpen = !isMenuOpen;
            }}
            class="w-full rounded-full p-1 text-2xl active:bg-white/20"
          >
            <IconMoreVert />
          </button>
        {/if}
      </div>
    </div>
  {/if}

  {#if renditionState || downloadState}
    <div class="absolute inset-x-4 top-16 text-black">
      {#if renditionState}
        <RenditionStatus state={renditionState} onCancelClick={() => cancelRendition(currentId)} />
      {:else if downloadState}
        <!-- Most files are loaded shortly -->
        <div in:fade={{ delay: 1000, duration: 150 }}>
          <DownloadStatus state={downloadState} />
        </div>
      {/if}
    </div>
  {/if}

  {#if isInfoOpen}
    <div
      class={[
        "absolute inset-x-0 bottom-0 transition-[height] duration-200",
        isPickingCategory ? "h-[65%]" : "h-[45%]",
      ]}
      transition:fly={{ y: 100, duration: 200 }}
      onintrostart={() => infoDrag.reset()}
      data-viewer-info
    >
      <div
        {@attach infoDrag.attach}
        class={["h-full", !infoDrag.isDragging && "transition-transform duration-200"]}
        style:transform="translateY({infoDrag.offset}px)"
      >
        <InfoPanel
          {info}
          bind:isPickingCategory
          onCategoryCreateClick={(parentId) => {
            parentCategoryId = parentId;
            overlays.open("categoryCreate");
          }}
          onCategoryRemoveClick={(category) => {
            removingCategory = category;
            overlays.open("categoryRemove");
          }}
        />
      </div>
    </div>
  {:else if isChromeVisible}
    <div
      bind:clientHeight={footerHeight}
      class="absolute inset-x-0 bottom-0 space-y-2 bg-black/60 py-3"
      style:view-transition-name="viewer-footer"
      transition:fade={{ duration: 150 }}
      data-viewer-footer
    >
      {#if fileIds.length > 1}
        <Filmstrip {fileIds} {index} onSelect={selectFile} />
      {/if}
      <div class="flex justify-around text-2xl">
        <button
          onclick={info?.exists ? toggleFavorite : undefined}
          class="rounded-full p-2 active:bg-white/20"
        >
          {#if info?.isFavorite}
            <IconFavorite class="text-red-500" />
          {:else}
            <IconFavoriteOutline />
          {/if}
        </button>
        <button onclick={slideActions?.onDownloadClick} class="rounded-full p-2 active:bg-white/20">
          <IconCloudDownload />
        </button>
        <button onclick={() => (isInfoOpen = true)} class="rounded-full p-2 active:bg-white/20">
          <IconInfoOutline />
        </button>
      </div>
    </div>
  {/if}

  {#if isMenuOpen}
    <!-- Prevents the slide from being tapped -->
    <div class="absolute inset-0"></div>
    <div class="absolute inset-x-0 top-14">
      <TopBarMenu
        bind:isOpen={isMenuOpen}
        {directoryId}
        onThumbnailClick={slideActions?.onThumbnailClick}
        onConvertClick={slideActions?.onConvertClick}
      />
    </div>
  {/if}
</div>

<CategoryCreateModal
  bind:isOpen={overlays.getter("categoryCreate"), overlays.setter("categoryCreate")}
  onCreateClick={(name: string) =>
    tryAction(() => createCategory(parentCategoryId, name), "카테고리를 만들지 못했어요.")}
/>
<CategoryRemoveModal
  bind:isOpen={overlays.getter("categoryRemove"), overlays.setter("categoryRemove")}
  category={removingCategory}
  fileId={currentId}
/>
{#if info?.exists}
  <ThumbnailBottomSheet
    bind:isOpen={overlays.getter("thumbnail"), overlays.setter("thumbnail")}
    {info}
    newThumbnailUrl={newThumbnail?.url}
    onConfirmClick={updateThumbnail}
  />
{/if}
