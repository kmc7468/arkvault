<script lang="ts">
  import { tick, untrack } from "svelte";
  import { fade, type TransitionConfig } from "svelte/transition";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { getFileDownloadState, isFileDownloading } from "#lib/client/transfer/index.ts";
  import { tryAction } from "#lib/features/errors.ts";
  import {
    CategoryCreateModal,
    CategoryRemoveModal,
    FileMenu,
  } from "#lib/features/filesystem/components/index.ts";
  import {
    createCategory,
    getDirectoryId,
    getRenditionState,
    setFileFavorite,
    uploadFileThumbnail,
    useFile,
    type FileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { TransferProgress } from "#lib/features/transfer/components/index.ts";
  import {
    DragToClose,
    FADE_DURATION,
    MOVE,
    OverlayGroup,
    coastDistance,
    preventPageZoom,
    releaseMotion,
    showToast,
    toTransition,
    type Motion,
  } from "#lib/ui/index.ts";
  import { formatDateTime } from "#lib/utils/index.ts";
  import Filmstrip from "./Filmstrip.svelte";
  import InfoPanel from "./InfoPanel.svelte";
  import Slide from "./Slide.svelte";
  import StatusCard from "./StatusCard.svelte";
  import ThumbnailBottomSheet from "./ThumbnailBottomSheet.svelte";
  import { animateLayout, captureLayout } from "./layout-motion.ts";
  import { closeViewer, dropViewer } from "./overlay-motion.ts";
  import type { SlideActions } from "./types.ts";

  import IconArrowBack from "~icons/material-symbols/arrow-back";
  import IconCloudDownloadOutline from "~icons/material-symbols/cloud-download-outline";
  import IconFavorite from "~icons/material-symbols/favorite";
  import IconFavoriteOutline from "~icons/material-symbols/favorite-outline";
  import IconInfoOutline from "~icons/material-symbols/info-outline";
  import IconMoreVert from "~icons/material-symbols/more-vert";

  interface Props {
    fileIds: Uuid[];
    id: Uuid;
    isOpened?: boolean; // Animations are janky if heavy work is done at the same time
    isOverlay?: boolean; // The previous page is behind the viewer
  }

  let { fileIds, id, isOpened = true, isOverlay = false }: Props = $props();

  // Percentages of the screen
  const INFO_HEIGHT = 45;
  const PICKER_HEIGHT = 65;
  const RENDERED_SLIDES = 2; // On each side
  const URL_UPDATE_DELAY = 300;
  const CHROME_HIDE_DELAY = 1500; // During playback

  let rootElement: HTMLElement | undefined = $state();
  let pagerElement: HTMLElement | undefined = $state();
  let index = $state(untrack(() => fileIds.indexOf(id)));
  let currentId = $derived(fileIds[index]!);
  let slides = $derived(
    fileIds
      .slice(Math.max(0, index - RENDERED_SLIDES), index + RENDERED_SLIDES + 1)
      .map((id, i) => ({ id, index: Math.max(0, index - RENDERED_SLIDES) + i })),
  );
  let settledId: Uuid | undefined = $state();

  const file = useFile(() => currentId);
  let info = $derived(file.current?.id === currentId ? file.current : undefined); // May be stale
  let downloadState = $derived(getFileDownloadState(currentId));
  let isConverting = $derived(!!getRenditionState(currentId));

  let isChromeVisible = $state(true);
  let isInfoOpen = $state(false);
  let isMenuOpen = $state(false);
  let isTouching = $state(false);
  let playingId: Uuid | undefined = $state();
  let footerHeight = $state(0);
  let dragOffset = $state(0);
  let isDragging = $state(false);
  let dragMotion: Motion = $state.raw(MOVE);
  const overlays = new OverlayGroup<"categoryCreate" | "categoryRemove" | "thumbnail">();

  let isPickingCategory = $state(false);
  let parentCategoryId: CategoryId = $state("root");
  let removingCategory: FileInfo["categories"][number] | undefined = $state.raw();
  const infoDrag = new DragToClose((velocity) => closeInfo(velocity));
  let infoMotion = MOVE;
  let finishDrop: (() => void) | undefined;

  let reportedActions: { id: Uuid; actions: SlideActions } | undefined = $state.raw();
  // The next slide may not be loaded yet
  let slideActions = $derived(
    reportedActions?.id === currentId ? reportedActions.actions : undefined,
  );
  let newThumbnail: { blob: Blob; url: string } | undefined = $state.raw();

  let directoryId = $derived(getDirectoryId(info?.parentId));
  let hasMenu = $derived(
    !!(
      directoryId ||
      slideActions?.onCacheClick ||
      slideActions?.onThumbnailClick ||
      slideActions?.onConvertClick
    ),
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

  const openInfo = () => {
    infoMotion = MOVE;
    isInfoOpen = true;
  };

  const closeInfo = (velocity: number) => {
    infoMotion = velocity
      ? releaseMotion((window.innerHeight * INFO_HEIGHT) / 100, velocity)
      : MOVE;
    isInfoOpen = false;
  };

  const slideUp: (element: Element) => () => TransitionConfig = () => () => ({
    ...infoMotion,
    css: (_, u) => `transform: translateY(${u * 100}%)`,
  });

  const handleSwipeDown = (offset: number, velocity: number) => {
    if (isInfoOpen) {
      closeInfo(velocity);
    } else if (navigation.canGoBack) {
      // Until the viewer is closed
      if (isOverlay) {
        dragMotion = MOVE;
        dragOffset = offset + coastDistance(Math.max(0, velocity));
      } else {
        dragOffset = offset;
        finishDrop = dropViewer(rootElement!, offset, velocity);
      }
      closeViewer(velocity);
    }
  };

  const handleTap = () => {
    // The information is closed only by dragging it down, and only videos have controls to hide then
    if (!isInfoOpen || (info?.exists && info.contentType.startsWith("video/"))) {
      isChromeVisible = !isChromeVisible;
    }
  };

  const trackTouches = ({ touches }: TouchEvent) => {
    isTouching = touches.length > 0;
  };

  const handlePlayingChange = (slideId: Uuid, isPlaying: boolean) => {
    if (isPlaying) {
      playingId = slideId;
    } else if (playingId === slideId) {
      playingId = undefined;
      // Not paused because of swiping to another file
      if (slideId === currentId) {
        isChromeVisible = true;
      }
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

  let previousLayout: ReturnType<typeof captureLayout> | undefined;

  $effect(() => {
    if (playingId !== currentId || !isChromeVisible || isTouching || isMenuOpen) return;
    const timeout = setTimeout(() => (isChromeVisible = false), CHROME_HIDE_DELAY);
    return () => clearTimeout(timeout);
  });

  $effect.pre(() => {
    void isInfoOpen;
    previousLayout = untrack(() => pagerElement && captureLayout(pagerElement));
  });

  $effect(() => {
    void isInfoOpen;
    // Slides are also updated by their effects
    void tick().then(() => previousLayout && animateLayout(previousLayout, infoMotion));
  });

  $effect(() => {
    void currentId;
    void isInfoOpen;
    isPickingCategory = false;
  });

  $effect(() => {
    if (currentId === id) return;

    const timeout = setTimeout(() => {
      if (isOverlay && !page.shallow) return; // Being closed

      // The back button always returns to the list
      const { search } = page.shallow?.url ?? page.url;
      void goto(`/file/${currentId}${search}`, {
        replace: true,
        reset: false,
        shallow: isOverlay,
      });
    }, URL_UPDATE_DELAY);
    return () => clearTimeout(timeout);
  });

  $effect(() => () => finishDrop?.());

  $effect(() => {
    const url = newThumbnail?.url;
    return () => url && URL.revokeObjectURL(url);
  });
</script>

<!-- Slides are scrolled to the initial position, and that after the screen is rotated -->
<svelte:window
  onresize={() => scrollToSlide(index)}
  ontouchstart={trackTouches}
  ontouchend={trackTouches}
  ontouchcancel={trackTouches}
/>

<div
  bind:this={rootElement}
  {@attach preventPageZoom}
  class="fixed inset-0 z-0 overflow-hidden text-white select-none"
>
  <div class="absolute inset-0 bg-black" data-viewer-backdrop data-viewer-fading></div>
  <div
    bind:this={pagerElement}
    {@attach () => untrack(() => scrollToSlide(index))}
    onscroll={handleScroll}
    style:translate="0 {dragOffset}px"
    style:transition={isDragging ? "none" : toTransition("translate", dragMotion)}
    class="relative size-full snap-x snap-mandatory scrollbar-none overflow-x-auto overflow-y-hidden overscroll-none"
    data-viewer-pager
  >
    <div class="h-full" style:width="{fileIds.length * 100}vw"></div>
    {#each slides as slide (slide.id)}
      <div
        class="absolute inset-y-0 w-screen snap-center snap-always overflow-hidden"
        style:left="{slide.index * 100}vw"
        data-viewer-slide={slide.id}
      >
        <div class="relative" style:height="{isInfoOpen ? 100 - INFO_HEIGHT : 100}%">
          <Slide
            id={slide.id}
            isActive={slide.id === currentId}
            isNear={Math.abs(slide.index - index) <= 1}
            isLoadable={isOpened &&
              (slide.id === currentId ||
                (settledId === currentId && Math.abs(slide.index - index) <= 1))}
            {isChromeVisible}
            {isInfoOpen}
            onActionsChange={(actions) => (reportedActions = { id: slide.id, actions })}
            {footerHeight}
            onDragDown={(offset) => {
              if (isInfoOpen) return;
              isDragging = true;
              dragOffset = offset;
            }}
            onDragEnd={(velocity) => {
              isDragging = false;
              dragMotion = releaseMotion(-dragOffset, velocity);
              dragOffset = 0;
            }}
            onPlayingChange={(isPlaying) => handlePlayingChange(slide.id, isPlaying)}
            onSceneCapture={previewThumbnail}
            onSettled={() => (settledId = slide.id)}
            onSwipeDown={handleSwipeDown}
            onSwipeUp={openInfo}
            onTap={handleTap}
          />
        </div>
      </div>
    {/each}
  </div>

  {#if isChromeVisible || isInfoOpen}
    <div
      class="absolute inset-x-0 top-0 flex items-center justify-between gap-x-2 bg-linear-to-b from-black/60 to-transparent px-2 pt-3 pb-6"
      transition:fade={{ duration: FADE_DURATION }}
      data-viewer-header
      data-viewer-fading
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

  {#if downloadState && isFileDownloading(downloadState.status) && !isConverting}
    <!-- Most files are loaded shortly -->
    <div
      class="absolute inset-x-4 top-16"
      in:fade={{ delay: 1000, duration: FADE_DURATION }}
      data-viewer-fading
    >
      <StatusCard title="다운로드하는 중">
        {#snippet description()}
          <TransferProgress progress={downloadState.progress} rate={downloadState.rate} />
        {/snippet}
      </StatusCard>
    </div>
  {/if}

  {#if isInfoOpen}
    <div
      class="absolute inset-x-0 bottom-0"
      style:height="{INFO_HEIGHT}%"
      transition:slideUp
      onintrostart={() => infoDrag.reset()}
      data-viewer-info
      data-viewer-fading
    >
      <div
        {@attach infoDrag.attach}
        class="rounded-t-4xl bg-raised [--backdrop:var(--color-raised)]"
        style:height="{(PICKER_HEIGHT / INFO_HEIGHT) * 100}%"
        style:transition={infoDrag.transition}
        style:transform="translateY(calc({infoDrag.offset}px - {isPickingCategory
          ? (1 - INFO_HEIGHT / PICKER_HEIGHT) * 100
          : 0}%))"
      >
        <!-- The bottom is outside the screen unless a category is being picked -->
        <InfoPanel
          height={isPickingCategory ? 100 : (INFO_HEIGHT / PICKER_HEIGHT) * 100}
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
      transition:fade={{ duration: FADE_DURATION }}
      data-viewer-footer
      data-viewer-fading
    >
      {#if fileIds.length > 1}
        <div class="h-12">
          {#if isOpened}
            <div in:fade={{ duration: FADE_DURATION }}>
              <Filmstrip {fileIds} {index} onSelect={selectFile} />
            </div>
          {/if}
        </div>
      {/if}
      <div class="flex justify-around text-xl">
        <button
          onclick={info?.exists ? toggleFavorite : undefined}
          class="rounded-full p-2.5 active:bg-white/20"
        >
          {#if info?.isFavorite}
            <IconFavorite class="text-red-500" />
          {:else}
            <IconFavoriteOutline />
          {/if}
        </button>
        <button
          onclick={slideActions?.onDownloadClick}
          class="rounded-full p-2.5 active:bg-white/20"
        >
          <IconCloudDownloadOutline />
        </button>
        <button onclick={openInfo} class="rounded-full p-2.5 active:bg-white/20">
          <IconInfoOutline />
        </button>
      </div>
    </div>
  {/if}

  {#if isMenuOpen}
    <!-- Prevents the slide from being tapped -->
    <div class="absolute inset-0"></div>
    <div class="absolute inset-x-0 top-14" data-viewer-fading>
      <FileMenu
        bind:isOpen={isMenuOpen}
        {directoryId}
        onCacheClick={slideActions?.onCacheClick}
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
