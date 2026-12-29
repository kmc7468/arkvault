<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { convertHeicToJpeg, isHeic } from "#lib/client/media/heic.ts";
  import { captureVideoThumbnail } from "#lib/client/media/thumbnail.ts";
  import { saveDecryptedFile } from "#lib/client/service-worker.ts";
  import { getFileDownloadState } from "#lib/client/transfer/index.ts";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import { Categories } from "#lib/features/filesystem/components/index.ts";
  import {
    addFileToCategory,
    cancelRendition,
    getVideoRenditionStreamUrl,
    getConversionSupport,
    getFileStreamUrl,
    getRenditionState,
    removeFileFromCategory,
    requestRendition,
    setFileFavorite,
    uploadFileThumbnail,
    useFile,
    type ConversionSupport,
    type DataKey,
    type FileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { FullscreenDiv, IconEntryButton, TopBar, showToast } from "#lib/ui/index.ts";
  import AddToCategoryBottomSheet from "./AddToCategoryBottomSheet.svelte";
  import DownloadStatus from "./DownloadStatus.svelte";
  import RenditionStatus from "./RenditionStatus.svelte";
  import TopBarMenu from "./TopBarMenu.svelte";
  import UnplayableNotice from "./UnplayableNotice.svelte";

  import IconMoreVert from "~icons/material-symbols/more-vert";
  import IconCamera from "~icons/material-symbols/camera";
  import IconClose from "~icons/material-symbols/close";
  import IconAddCircle from "~icons/material-symbols/add-circle";

  let { data } = $props();

  const file = useFile(() => data.id);
  let info = $derived(file.current);
  let downloadState = $derived(getFileDownloadState(data.id));
  let renditionState = $derived(getRenditionState(data.id));
  let isConverting = $derived(!!renditionState);

  let isMenuOpen = $state(false);
  let isAddToCategoryBottomSheetOpen = $state(false);

  let isLoadRequested = $state(false);
  let viewerType: "image" | "video" | undefined = $state();
  let fileUrl: string | undefined = $state();
  let convertedImageUrl: string | undefined = $state();
  let videoElement: HTMLVideoElement | undefined = $state();
  let renditionUrl: string | undefined = $state();
  let unplayableTrack: "video" | "audio" | undefined = $state();
  let conversionSupport: ConversionSupport | undefined = $state();
  let interruptedPlayback: { time: number; isPaused: boolean } | undefined;
  let isConvertible = $derived(conversionSupport === "supported" || conversionSupport === "silent");

  const convertImage = async () => {
    if (!info?.contentType || !isHeic(info.contentType) || !fileUrl || convertedImageUrl) return;

    const { id } = info;
    try {
      const jpeg = await convertHeicToJpeg(fileUrl);
      if (id === data.id) {
        convertedImageUrl = URL.createObjectURL(jpeg);
      }
    } catch (e) {
      showErrorToast(e, "이미지를 표시하지 못했어요.");
    }
  };

  const loadRendition = async (file: FileInfo) => {
    // The original file may still be playable (e.g. offline)
    const url = await getVideoRenditionStreamUrl(file).catch(() => null);
    if (url && file.id === data.id) {
      if (videoElement?.videoWidth) {
        interruptedPlayback = { time: videoElement.currentTime, isPaused: videoElement.paused };
      }
      renditionUrl = url;
      unplayableTrack = undefined;
      conversionSupport = undefined;
    }
  };

  const resumePlayback = () => {
    if (!interruptedPlayback || !videoElement) return;

    const { time, isPaused } = interruptedPlayback;
    interruptedPlayback = undefined;
    videoElement.currentTime = time;
    if (!isPaused) {
      void videoElement.play().catch(console.error);
    }
  };

  // Browsers ignore unsupported tracks instead of failing, as long as another one is playable
  const checkPlayability = async (isVideoPlayable: boolean) => {
    if (renditionUrl) {
      if (!isVideoPlayable) {
        unplayableTrack = "video";
        conversionSupport = "unsupported"; // Already converted
      }
      return;
    }

    const file = info as FileInfo;
    // Let the user try if unknown (e.g. offline)
    const support = await getConversionSupport(file, isVideoPlayable).catch(() =>
      isVideoPlayable ? "unnecessary" : "supported",
    );
    if (file.id !== data.id || renditionUrl) return;

    conversionSupport = support;
    if (support !== "unnecessary") {
      unplayableTrack = isVideoPlayable ? "audio" : "video";
    }
  };

  const handleVideoError = () => {
    unplayableTrack = "video";
    void checkPlayability(false);
  };

  const convertVideo = () =>
    tryAction(async () => {
      const result = await requestRendition(info as FileInfo);
      if (result === "unnecessary") {
        showToast("변환하지 않아도 재생할 수 있는 동영상이에요.");
      } else if (result === "unsupported") {
        showToast("변환을 지원하지 않는 동영상이에요.");
      }
    }, "동영상을 변환하지 못했어요.");

  const saveFile = () => {
    if (info?.exists) {
      saveDecryptedFile(info.id, info.name);
    }
  };

  const updateThumbnail = (dataKey: DataKey) =>
    tryAction(async () => {
      const thumbnail = await captureVideoThumbnail(videoElement!);
      await uploadFileThumbnail(data.id, thumbnail, dataKey);
    }, "썸네일을 설정하지 못했어요.");

  const addToCategory = async (categoryId: number) => {
    if (
      await tryAction(
        () => addFileToCategory(data.id, categoryId),
        "카테고리에 파일을 추가하지 못했어요.",
      )
    ) {
      isAddToCategoryBottomSheetOpen = false;
    }
  };

  const removeFromCategory = (categoryId: number) =>
    tryAction(
      () => removeFileFromCategory(data.id, categoryId),
      "카테고리에서 파일을 제거하지 못했어요.",
    );

  const toggleFavorite = () =>
    tryAction(
      () => setFileFavorite(info as FileInfo, !info?.isFavorite),
      "즐겨찾기를 변경하지 못했어요.",
    );

  $effect.pre(() => {
    void data.id; // Reset the viewer when navigating to another file
    isLoadRequested = false;
    viewerType = undefined;
    fileUrl = undefined;
    convertedImageUrl = undefined;
    renditionUrl = undefined;
    unplayableTrack = undefined;
    conversionSupport = undefined;
    interruptedPlayback = undefined;
  });

  $effect(() => {
    if (info?.dataKey) {
      const contentType = info.contentType;
      if (contentType.startsWith("image")) {
        viewerType = "image";
      } else if (contentType.startsWith("video")) {
        viewerType = "video";
      }

      untrack(() => {
        if (isLoadRequested) return;
        isLoadRequested = true;

        const file = info as FileInfo;
        const isAlreadyDownloading = !!downloadState;
        Promise.all([getFileStreamUrl(file), viewerType === "video" && loadRendition(file)])
          .then(([url]) => {
            if (file.id !== data.id) return;

            fileUrl = url;
            if (!viewerType && !isAlreadyDownloading) {
              saveFile();
            }
          })
          .catch((e) => showErrorToast(e, "파일을 불러오지 못했어요."));
      });
    }
  });

  $effect(() => {
    if (!isConverting) return;
    const file = untrack(() => info as FileInfo);
    return () => void loadRendition(file);
  });

  $effect(() => {
    const url = convertedImageUrl;
    return () => url && URL.revokeObjectURL(url);
  });
</script>

<svelte:head>
  <title>파일</title>
</svelte:head>

<TopBar title={info?.name}>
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
      directoryId={["category", "gallery", "search", "favorite"].includes(
        page.url.searchParams.get("from") ?? "",
      )
        ? info?.parentId
        : undefined}
      onDownloadClick={fileUrl ? saveFile : undefined}
      onConvertClick={viewerType === "video" &&
      fileUrl &&
      !renditionUrl &&
      !isConverting &&
      isConvertible
        ? convertVideo
        : undefined}
      isFavorite={info?.isFavorite}
      onToggleFavorite={toggleFavorite}
    />
  </div>
</TopBar>
<FullscreenDiv>
  <div class="space-y-4 pb-4">
    {#if downloadState}
      <DownloadStatus state={downloadState} />
    {/if}
    {#if renditionState}
      <RenditionStatus state={renditionState} onCancelClick={() => cancelRendition(data.id)} />
    {/if}
    {#if info && viewerType && !(unplayableTrack === "video" && isConverting)}
      <div class="flex w-full justify-center">
        {#snippet viewerLoading(message: string)}
          <p class="text-gray-500">{message}</p>
        {/snippet}

        {#if viewerType === "image"}
          {#if fileUrl}
            <img src={convertedImageUrl ?? fileUrl} alt={info.name} onerror={convertImage} />
          {:else}
            {@render viewerLoading("이미지를 불러오고 있어요.")}
          {/if}
        {:else if viewerType === "video"}
          {#if fileUrl && unplayableTrack === "video"}
            <UnplayableNotice
              track="video"
              support={conversionSupport}
              onConvertClick={convertVideo}
            />
          {:else if fileUrl}
            <div class="flex w-full flex-col space-y-2">
              <video
                bind:this={videoElement}
                src={renditionUrl ?? fileUrl}
                onloadedmetadata={resumePlayback}
                onloadeddata={() => checkPlayability(videoElement!.videoWidth > 0)}
                onerror={handleVideoError}
                controls
                muted
                class="aspect-[auto_16/9] max-h-[60svh] w-full bg-black object-contain"
              ></video>
              {#if unplayableTrack === "audio" && !isConverting}
                <UnplayableNotice
                  track="audio"
                  support={conversionSupport}
                  onConvertClick={convertVideo}
                />
              {/if}
              <IconEntryButton
                icon={IconCamera}
                onclick={() => updateThumbnail(info!.dataKey!)}
                class="w-full"
              >
                이 장면을 썸네일로 설정하기
              </IconEntryButton>
            </div>
          {:else}
            {@render viewerLoading("비디오를 불러오고 있어요.")}
          {/if}
        {/if}
      </div>
    {/if}
    <div class="space-y-2">
      <p class="text-lg font-bold">카테고리</p>
      <div class="space-y-1">
        <Categories
          categories={info?.categories ?? []}
          categoryMenuIcon={IconClose}
          onCategoryClick={({ id }) => goto(`/category/${id}`)}
          onCategoryMenuClick={({ id }) => removeFromCategory(id)}
        />
        <IconEntryButton
          icon={IconAddCircle}
          onclick={() => (isAddToCategoryBottomSheetOpen = true)}
          class="h-12 w-full"
          iconClass="text-gray-600"
          textClass="text-gray-700"
        >
          카테고리에 추가하기
        </IconEntryButton>
      </div>
    </div>
  </div>
</FullscreenDiv>

<AddToCategoryBottomSheet
  bind:isOpen={isAddToCategoryBottomSheetOpen}
  onAddToCategoryClick={addToCategory}
/>
