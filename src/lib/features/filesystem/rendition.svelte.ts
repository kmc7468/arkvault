import { limitFunction } from "p-limit";
import { SvelteMap } from "svelte/reactivity";
import { createUploadDirectoryPath } from "#lib/client/cache/index.ts";
import { generateThumbnail, generateThumbnailFromUrl } from "#lib/client/media/thumbnail.ts";
import {
  canPlayCodec,
  convertMedia,
  inspectLegacyMedia,
  inspectMedia,
} from "#lib/client/media/transcoder.ts";
import { canConvertLegacyMedia, planConversion } from "#lib/client/media/transcoding/plan.ts";
import type { ConversionPlan, MediaSource } from "#lib/client/media/transcoding/types.ts";
import { deleteDirectory, getFile } from "#lib/client/storage/opfs.ts";
import { withWakeLock } from "#lib/client/wake-lock.ts";
import {
  getVideoRenditionStreamUrl,
  getFileStreamUrl,
  uploadVideoRendition,
  uploadFileThumbnail,
  type StreamableFile,
} from "./content.ts";

// Renditions are playable copies of videos which browsers can't play

export interface RenditionState {
  status: "queued" | "converting" | "uploading";
  progress: number;
}

const states = new SvelteMap<number, RenditionState>();
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- Not used by components
const abortControllers = new Map<number, AbortController>();

export const getRenditionState = (fileId: number) => {
  return states.get(fileId);
};

export const isRenditionInProgress = () => {
  return states.size > 0;
};

export const cancelRendition = (fileId: number) => {
  abortControllers.get(fileId)?.abort();
};

// `silent` videos lose their sound when converted
export type ConversionSupport = "unnecessary" | "supported" | "silent" | "unsupported";

const resolvePlan = async (
  source: MediaSource,
  {
    isPlayable,
    isAutomatic,
    signal,
  }: {
    isPlayable: boolean;
    isAutomatic?: boolean;
    signal?: AbortSignal;
  },
): Promise<{ plan?: ConversionPlan; support: ConversionSupport }> => {
  const media = await inspectMedia(source, { signal });
  const plan = planConversion(media, { isPlayable, canPlayCodec });
  if (!plan) {
    // Files may only have audio, even if their types are of videos
    const isAudio = !!media && !media.hasVideo;
    return { support: isPlayable || isAudio ? "unnecessary" : "unsupported" };
  } else if (isAutomatic && (plan.type === "legacy" || plan.transcodesVideo)) {
    return { support: "unnecessary" };
  } else if (plan.type === "standard") {
    return { plan, support: "supported" };
  }

  const info = await inspectLegacyMedia(source, { signal });
  return canConvertLegacyMedia(info, { isPlayable })
    ? { plan, support: info.hasAudio && !info.canDecodeAudio ? "silent" : "supported" }
    : { support: "unsupported" };
};

// `isPlayable` only tells about the video track
export const getConversionSupport = async (file: StreamableFile, isPlayable: boolean) => {
  return (await resolvePlan(await getFileStreamUrl(file), { isPlayable })).support;
};

const DELETION_RETRY_INTERVAL_MS = 200;
const MAX_DELETION_RETRIES = 50;

// Files stay locked for a while after the worker writing them is terminated
const deleteTemporaryDirectory = async (path: string) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await deleteDirectory(path);
    } catch (e) {
      if (attempt >= MAX_DELETION_RETRIES) {
        console.error(e); // Deleted at a later startup
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, DELETION_RETRY_INTERVAL_MS));
    }
  }
};

const createRendition = limitFunction(
  async (
    file: StreamableFile,
    source: MediaSource,
    plan: ConversionPlan,
    isPlayable: boolean,
    signal: AbortSignal,
  ) => {
    signal.throwIfAborted();
    // Other devices may have converted it, or the previous query may have failed
    if (await getVideoRenditionStreamUrl(file)) return;

    signal.throwIfAborted();
    states.set(file.id, { status: "converting", progress: 0 });

    const directoryPath = createUploadDirectoryPath();
    const path = `${directoryPath}/rendition`;
    try {
      await convertMedia(source, plan, path, {
        signal,
        onProgress: (progress) => states.set(file.id, { status: "converting", progress }),
      });

      const rendition = new Blob([(await getFile(path))!], { type: "video/mp4" });
      const thumbnail = await generateThumbnail(rendition);
      if (!thumbnail) {
        throw new Error("The converted video isn't playable");
      }

      const { videoCodec, audioCodec } = (await inspectMedia(rendition, { signal }))!;
      if (!videoCodec) {
        throw new Error("Unknown video codec");
      } else if (isPlayable && !audioCodec) {
        throw new Error("The unsupported audio isn't converted");
      }

      signal.throwIfAborted();
      states.set(file.id, { status: "uploading", progress: 0 });
      await uploadVideoRendition(
        file.id,
        rendition,
        { videoCodec, audioCodec },
        file.dataKey!,
        (progress) => states.set(file.id, { status: "uploading", progress }),
      );

      if (!isPlayable) {
        await uploadFileThumbnail(file.id, thumbnail, file.dataKey!).catch(console.error);
      }
    } finally {
      await deleteTemporaryDirectory(directoryPath);
    }
  },
  { concurrency: 1 },
);

const rejectOnAbort = (signal: AbortSignal) => {
  return new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
};

export const requestRendition = async (
  file: StreamableFile,
  options?: {
    source?: Blob;
    isPlayable?: boolean;
    // Skips slow conversions, which reencode the video
    isAutomatic?: boolean;
  },
) => {
  if (abortControllers.has(file.id)) return "canceled"; // Already in progress

  const abortController = new AbortController();
  abortControllers.set(file.id, abortController);
  try {
    if (!options?.isAutomatic) {
      states.set(file.id, { status: "queued", progress: 0 });
    }

    const source = options?.source ?? (await getFileStreamUrl(file));
    const isPlayable =
      options?.isPlayable ?? !!(await generateThumbnailFromUrl(source as string, file.contentType));
    const { plan, support } = await resolvePlan(source, {
      isPlayable,
      isAutomatic: options?.isAutomatic,
      signal: abortController.signal,
    });
    if (!plan) return support;

    states.set(file.id, { status: "queued", progress: 0 });
    await withWakeLock(() =>
      Promise.race([
        createRendition(file, source, plan, isPlayable, abortController.signal),
        rejectOnAbort(abortController.signal), // May be waiting for others
      ]),
    );
    return "created";
  } catch (e) {
    if (abortController.signal.aborted) return "canceled";
    throw e;
  } finally {
    abortControllers.delete(file.id);
    states.delete(file.id);
  }
};
