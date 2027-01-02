<script module lang="ts">
  let isMuted = $state(true); // Shared by all videos
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { fade } from "svelte/transition";
  import { captureVideoThumbnail } from "#lib/client/media/thumbnail.ts";
  import { showErrorToast, tryAction } from "#lib/features/errors.ts";
  import {
    cacheFile,
    cancelRendition,
    getConversionSupport,
    getFileStreamUrl,
    getRenditionState,
    getVideoRenditionStreamUrl,
    requestRendition,
    saveFile,
    type ConversionSupport,
    type FileInfo,
  } from "#lib/features/filesystem/index.ts";
  import { FADE_DURATION, SlideGestures, showToast } from "#lib/ui/index.ts";
  import { clamp } from "#lib/utils/math.ts";
  import LoadFailureNotice from "./LoadFailureNotice.svelte";
  import RenditionStatus from "./RenditionStatus.svelte";
  import UnplayableNotice from "./UnplayableNotice.svelte";
  import VideoControls from "./VideoControls.svelte";
  import type { SlideProps } from "./types.ts";

  import IconFastForward from "~icons/material-symbols/fast-forward";
  import IconFastRewind from "~icons/material-symbols/fast-rewind";

  interface Props extends SlideProps {
    info: FileInfo;
    thumbnailUrl: string | undefined;
  }

  let {
    footerHeight,
    info,
    isActive,
    isChromeVisible,
    isInfoOpen,
    isLoadable,
    isNear,
    onActionsChange,
    onDragDown,
    onDragEnd,
    onPlayingChange,
    onSceneCapture,
    onSettled,
    onSwipeDown,
    onSwipeUp,
    onTap,
    thumbnailUrl,
  }: Props = $props();

  const FAST_PLAYBACK_RATE = 2;
  const SEEK_SECONDS = 10;
  const SEEK_NOTICE_DURATION = 800;

  let renditionState = $derived(getRenditionState(info.id));
  let isConverting = $derived(!!renditionState);
  let isRenditionLoading = $state(false);

  let isLoadRequested = false;
  let isLoaded = $state(false);
  let hasLoadFailed = $state(false);
  let hasFrame = $state(false);
  let element: HTMLVideoElement | undefined = $state();
  let fileUrl: string | undefined = $state();
  let renditionUrl: string | undefined = $state();
  let unplayableTrack: "video" | "audio" | undefined = $state();
  let conversionSupport: ConversionSupport | undefined = $state();
  let interruptedPlayback: { time: number; isPaused: boolean } | undefined;
  let isConvertible = $derived(conversionSupport === "supported" || conversionSupport === "silent");

  let isPaused = $state(true);
  let currentTime = $state(0);
  let duration = $state(0);
  let playbackRate = $state(1);
  // Accumulated while it is displayed. Negative if rewound
  let seek: { seconds: number } | undefined = $state.raw();

  let videoSize: { width: number; height: number } | undefined = $state.raw();
  let thumbnailAspectRatio: number | undefined = $state();
  let aspectRatio = $derived(videoSize ? videoSize.width / videoSize.height : thumbnailAspectRatio);

  const seekBy = (seconds: number) => {
    if (!isLoaded || !element) return;

    const from = element.currentTime;
    const to = clamp(from + seconds, 0, element.duration);
    element.currentTime = to;

    // Only what is actually moved is counted, as the video may end first
    const isSameDirection = seek && Math.sign(seek.seconds) === Math.sign(seconds);
    const total = (isSameDirection ? seek!.seconds : 0) + to - from;
    seek = Math.round(Math.abs(total)) > 0 ? { seconds: total } : undefined;
  };

  const gestures = new SlideGestures({
    onDoubleTap: (side) => seekBy(side === "left" ? -SEEK_SECONDS : SEEK_SECONDS),
    onDragDown: (offset) => onDragDown(offset),
    onDragEnd: (velocity) => onDragEnd(velocity),
    getContentSize: () => (isLoaded ? videoSize : undefined),
    onHoldEnd: () => (playbackRate = 1),
    onHoldStart: () => {
      if (isPaused) return false;
      playbackRate = FAST_PLAYBACK_RATE;
      return true;
    },
    onSwipeDown: (offset, velocity) => onSwipeDown(offset, velocity),
    onSwipeUp: () => onSwipeUp(),
    onTap: () => onTap(),
  });

  const loadRendition = async () => {
    // The original file may still be playable (e.g. offline)
    const url = await getVideoRenditionStreamUrl(info).catch(() => null);
    if (url) {
      if (element?.videoWidth) {
        interruptedPlayback = { time: element.currentTime, isPaused: element.paused };
      }
      renditionUrl = url;
      hasLoadFailed = false;
      unplayableTrack = undefined;
      conversionSupport = undefined;
    }
  };

  const resumePlayback = () => {
    if (!interruptedPlayback || !element) return;

    const { time, isPaused: wasPaused } = interruptedPlayback;
    interruptedPlayback = undefined;
    element.currentTime = time;
    if (!wasPaused && isActive) {
      void element.play().catch(console.error);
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

    // The file can't be read if unknown (e.g. offline)
    const support = await getConversionSupport(info, isVideoPlayable).catch(() => undefined);
    if (renditionUrl) return;
    if (!support) {
      if (!isVideoPlayable) {
        failLoading();
      }
      return;
    }

    conversionSupport = support;
    if (support !== "unnecessary") {
      unplayableTrack = isVideoPlayable ? "audio" : "video";
    }
  };

  const failLoading = () => {
    unplayableTrack = undefined;
    if (!isNear) return;

    hasLoadFailed = true;
    isLoaded = false;
    hasFrame = false;
    isPaused = true;
  };

  const retryLoading = () => {
    hasLoadFailed = false;
  };

  const handleVideoError = () => {
    // Even playable videos fail if they can't be read
    if (element?.error?.code === MediaError.MEDIA_ERR_NETWORK) {
      interruptedPlayback = { time: element.currentTime, isPaused: element.paused };
      failLoading();
      return;
    }

    unplayableTrack = "video";
    void checkPlayability(false);
  };

  const cacheVideo = () => tryAction(() => cacheFile(info), "앱에 보관하지 못했어요.");

  const convertVideo = () =>
    tryAction(async () => {
      const result = await requestRendition(info);
      if (result === "unnecessary") {
        showToast("변환하지 않아도 재생할 수 있는 동영상이에요.");
      } else if (result === "unsupported") {
        showToast("변환을 지원하지 않는 동영상이에요.");
      }
    }, "동영상을 변환하지 못했어요.");

  const captureScene = () =>
    tryAction(async () => {
      element!.pause();
      onSceneCapture(await captureVideoThumbnail(element!));
    }, "이 장면을 불러오지 못했어요.");

  $effect(() => {
    if (!info.dataKey || isLoadRequested || !isActive || !isLoadable) return;
    isLoadRequested = true;

    Promise.all([getFileStreamUrl(info), loadRendition()])
      .then(([url]) => {
        if (isNear) fileUrl = url;
      })
      .catch((e) => showErrorToast(e, "파일을 불러오지 못했어요."));
  });

  $effect(() => {
    if (!seek) return;
    const timeout = setTimeout(() => (seek = undefined), SEEK_NOTICE_DURATION);
    return () => clearTimeout(timeout);
  });

  // Decoders are limited
  $effect(() => {
    if (!isNear) {
      isLoadRequested = false;
      isLoaded = false;
      hasLoadFailed = false;
      hasFrame = false;
      isPaused = true; // Pauses aren't reported once the element is removed
      fileUrl = undefined;
      interruptedPlayback = undefined;
    }
  });

  $effect(() => {
    if (!isActive) {
      element?.pause();
      gestures.reset();
    } else if (isLoaded || hasLoadFailed || unplayableTrack) {
      untrack(onSettled);
    }
  });

  $effect(() => {
    void isInfoOpen; // The size of the slide changes
    gestures.reset();
  });

  $effect(() => {
    const isPlaying = isActive && !isPaused;
    untrack(() => onPlayingChange(isPlaying));
  });

  $effect(() => {
    if (!isActive) return;

    const { id, name } = info;
    const actions = {
      onCacheClick: fileUrl && unplayableTrack !== "video" ? cacheVideo : undefined,
      onDownloadClick: fileUrl ? () => saveFile({ id, name }) : undefined,
      onThumbnailClick: element ? captureScene : undefined,
      onConvertClick: !renditionUrl && !isConverting && isConvertible ? convertVideo : undefined,
    };
    untrack(() => onActionsChange(actions));
  });

  $effect(() => {
    if (!isConverting) return;
    return () => {
      isRenditionLoading = true;
      void loadRendition().finally(() => (isRenditionLoading = false));
    };
  });
</script>

<div
  {@attach gestures.attach}
  class={["@container-size relative h-full", gestures.isZoomed ? "touch-none" : "touch-pan-x"]}
>
  <div
    {@attach gestures.attachContent}
    class="relative h-full"
    style:transition={gestures.transition}
    style:transform="translate({gestures.transform.x}px, {gestures.transform.y}px) scale({gestures
      .transform.scale})"
  >
    <!-- Fits the video exactly, as it is animated when the viewer is opened and closed -->
    <div
      class="absolute inset-0 m-auto overflow-clip"
      style:width={aspectRatio && `min(100cqw, 100cqh * ${aspectRatio})`}
      style:height={aspectRatio && `min(100cqh, 100cqw / ${aspectRatio})`}
      data-viewer-media={isActive && aspectRatio ? info.id : undefined}
      data-viewer-moving
    >
      <div class="relative size-full">
        {#if fileUrl && unplayableTrack !== "video" && !hasLoadFailed}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video
            bind:this={element}
            {@attach (element) => {
              // The first frame is painted later than it is loaded
              element.requestVideoFrameCallback(() => (hasFrame = true));
            }}
            bind:paused={isPaused}
            bind:currentTime
            bind:duration
            bind:muted={isMuted}
            bind:playbackRate
            src={renditionUrl ?? fileUrl}
            onloadedmetadata={resumePlayback}
            onloadeddata={() => {
              isLoaded = true;
              const { videoWidth: width, videoHeight: height } = element!;
              videoSize = width && height ? { width, height } : undefined;
              void checkPlayability(element!.videoWidth > 0);
            }}
            onerror={handleVideoError}
            playsinline
            class="absolute inset-0 size-full object-contain"
          ></video>
        {/if}
        {#if thumbnailUrl && !hasFrame}
          <img
            src={thumbnailUrl}
            alt=""
            onload={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget as HTMLImageElement;
              thumbnailAspectRatio = naturalWidth / naturalHeight;
            }}
            out:fade={{ duration: FADE_DURATION }}
            class="absolute inset-0 size-full object-contain"
          />
        {/if}
      </div>
    </div>
  </div>
</div>

{#if playbackRate > 1}
  <div
    class="pointer-events-none absolute inset-x-0 top-20 flex justify-center"
    transition:fade={{ duration: FADE_DURATION }}
  >
    <p class="flex items-center gap-x-1 rounded-full bg-black/60 px-4 py-2 text-sm font-medium">
      {FAST_PLAYBACK_RATE}배속
      <IconFastForward class="text-[1.35rem]" />
    </p>
  </div>
{/if}

{#if seek}
  <div
    class={[
      "pointer-events-none absolute inset-y-0 flex w-1/2 items-center justify-center",
      seek.seconds < 0 ? "left-0" : "right-0",
    ]}
    transition:fade={{ duration: FADE_DURATION }}
  >
    <p class="flex items-center gap-x-1 rounded-full bg-black/60 px-4 py-2 text-sm font-medium">
      {#if seek.seconds < 0}
        <IconFastRewind class="text-[1.35rem]" />
      {/if}
      {Math.round(Math.abs(seek.seconds))}초
      {#if seek.seconds > 0}
        <IconFastForward class="text-[1.35rem]" />
      {/if}
    </p>
  </div>
{/if}

{#if hasLoadFailed}
  <LoadFailureNotice onRetryClick={retryLoading} />
{:else if fileUrl && unplayableTrack === "video"}
  {#if !isConverting && !isRenditionLoading}
    <UnplayableNotice track="video" support={conversionSupport} onConvertClick={convertVideo} />
  {/if}
{:else if isLoaded && isActive && isChromeVisible}
  <VideoControls
    bind:isPaused
    bind:currentTime
    bind:isMuted
    {duration}
    bottomInset={isInfoOpen ? 0 : footerHeight}
    onFullscreenClick={() => element?.requestFullscreen()}
  >
    {#if unplayableTrack === "audio" && !isConverting && !isInfoOpen}
      <UnplayableNotice track="audio" support={conversionSupport} onConvertClick={convertVideo} />
    {/if}
  </VideoControls>
{/if}

{#if renditionState && (unplayableTrack === "video" || videoSize || hasLoadFailed)}
  <RenditionStatus
    isVideoPlayable={unplayableTrack !== "video"}
    state={renditionState}
    onCancelClick={() => cancelRendition(info.id)}
  />
{/if}
