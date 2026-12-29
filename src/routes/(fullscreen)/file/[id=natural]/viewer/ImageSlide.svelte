<script lang="ts">
  import { untrack } from "svelte";
  import { fade } from "svelte/transition";
  import { convertHeicToJpeg, isHeic } from "#lib/client/media/heic.ts";
  import { saveDecryptedFile } from "#lib/client/service-worker.ts";
  import { getFileStreamUrl, type FileInfo } from "#lib/features/filesystem/index.ts";
  import { FADE_DURATION, SlideGestures } from "#lib/ui/index.ts";
  import type { SlideProps } from "./types.ts";

  interface Props extends SlideProps {
    info: FileInfo;
    thumbnailUrl: string | undefined;
  }

  let {
    info,
    isActive,
    isInfoOpen,
    isLoadable,
    onActionsChange,
    onDragDown,
    onDragEnd,
    onSettled,
    onSwipeDown,
    onSwipeUp,
    onTap,
    thumbnailUrl,
  }: Props = $props();

  let fileUrl: string | undefined = $state();
  let convertedUrl: string | undefined = $state();
  let imageSize: { width: number; height: number } | undefined = $state.raw();
  let thumbnailAspectRatio: number | undefined = $state();
  let aspectRatio = $derived(imageSize ? imageSize.width / imageSize.height : thumbnailAspectRatio);
  let hasFailed = $state(false);
  let isLoadRequested = false;
  const abortController = new AbortController();

  const gestures = new SlideGestures({
    onDragDown: (offset) => onDragDown(offset),
    onDragEnd: (velocity) => onDragEnd(velocity),
    getContentSize: () => imageSize,
    onSwipeDown: (offset, velocity) => onSwipeDown(offset, velocity),
    onSwipeUp: () => onSwipeUp(),
    onTap: () => onTap(),
  });

  const showImage = async (image: HTMLImageElement) => {
    // Large images are decoded later than they are loaded
    await image.decode().catch(() => {});
    imageSize = { width: image.naturalWidth, height: image.naturalHeight };
  };

  const convertImage = async () => {
    if (!isHeic(info.contentType) || convertedUrl) {
      hasFailed = true;
      return;
    }

    try {
      const jpeg = await convertHeicToJpeg(fileUrl!, abortController.signal);
      if (!abortController.signal.aborted) {
        convertedUrl = URL.createObjectURL(jpeg);
      }
    } catch (e) {
      if (!abortController.signal.aborted) {
        console.error(e);
        hasFailed = true;
      }
    }
  };

  $effect(() => {
    if (!info.dataKey || isLoadRequested || !isLoadable) return;
    isLoadRequested = true;

    getFileStreamUrl(info)
      .then((url) => {
        fileUrl = url;
      })
      .catch((e) => {
        console.error(e);
        hasFailed = true;
      });
  });

  $effect(() => {
    if (isActive && (imageSize || hasFailed)) {
      untrack(onSettled);
    }
  });

  $effect(() => {
    if (!isActive) {
      gestures.reset();
      return;
    }

    const { id, name } = info;
    const actions = { onDownloadClick: fileUrl ? () => saveDecryptedFile(id, name) : undefined };
    untrack(() => onActionsChange(actions));
  });

  $effect(() => {
    void isInfoOpen; // The size of the slide changes
    gestures.reset();
  });

  $effect(() => () => {
    abortController.abort();
    if (convertedUrl) {
      URL.revokeObjectURL(convertedUrl);
    }
  });
</script>

<div
  {@attach gestures.attach}
  class={["@container-size h-full", gestures.isZoomed ? "touch-none" : "touch-pan-x"]}
>
  <div
    {@attach gestures.attachContent}
    class="relative h-full"
    style:transition={gestures.transition}
    style:transform="translate({gestures.transform.x}px, {gestures.transform.y}px) scale({gestures
      .transform.scale})"
  >
    <!-- Fits the image exactly, as it is animated when the viewer is opened and closed -->
    <div
      class="absolute inset-0 m-auto overflow-clip"
      style:width={aspectRatio && `min(100cqw, 100cqh * ${aspectRatio})`}
      style:height={aspectRatio && `min(100cqh, 100cqw / ${aspectRatio})`}
      data-viewer-media={isActive && aspectRatio ? info.id : undefined}
      data-viewer-moving
    >
      <div class="relative size-full">
        {#if fileUrl}
          <img
            src={convertedUrl ?? fileUrl}
            alt={info.name}
            onload={(e) => showImage(e.currentTarget as HTMLImageElement)}
            onerror={convertImage}
            draggable="false"
            class={["absolute inset-0 size-full object-contain", !imageSize && "opacity-0"]}
          />
        {/if}
        {#if thumbnailUrl && !imageSize}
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
  {#if hasFailed}
    <div class="pointer-events-none absolute inset-0 flex items-center justify-center">
      <p class="rounded-xl bg-black/60 px-4 py-2 text-sm">이미지를 표시하지 못했어요.</p>
    </div>
  {/if}
</div>
