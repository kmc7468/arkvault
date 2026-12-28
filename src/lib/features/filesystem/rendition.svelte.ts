import { limitFunction } from "p-limit";
import { SvelteMap } from "svelte/reactivity";
import { createUploadDirectoryPath } from "#lib/client/cache/index.ts";
import { generateThumbnail, generateThumbnailFromUrl } from "#lib/client/media/thumbnail.ts";
import { canPlayCodec, convertMedia, inspectMedia } from "#lib/client/media/transcoder.ts";
import { planConversion } from "#lib/client/media/transcoding/plan.ts";
import type { ConversionPlan, MediaSource } from "#lib/client/media/transcoding/types.ts";
import { deleteDirectory, getFile } from "#lib/client/storage/opfs.ts";
import { withWakeLock } from "#lib/client/wake-lock.ts";
import {
  getFileStreamUrl,
  uploadFileRendition,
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

const createRendition = limitFunction(
  async (
    file: StreamableFile,
    source: MediaSource,
    plan: ConversionPlan,
    needsThumbnail: boolean,
    signal: AbortSignal,
  ) => {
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
      }

      signal.throwIfAborted();
      states.set(file.id, { status: "uploading", progress: 0 });
      await uploadFileRendition(
        file.id,
        rendition,
        { videoCodec, audioCodec },
        file.dataKey!,
        (progress) => states.set(file.id, { status: "uploading", progress }),
      );

      if (needsThumbnail) {
        await uploadFileThumbnail(file.id, thumbnail, file.dataKey!).catch(console.error);
      }
    } finally {
      await deleteDirectory(directoryPath).catch(console.error);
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
  if (abortControllers.has(file.id)) return "skipped";

  const abortController = new AbortController();
  abortControllers.set(file.id, abortController);
  try {
    if (!options?.isAutomatic) {
      states.set(file.id, { status: "queued", progress: 0 });
    }

    const source = options?.source ?? (await getFileStreamUrl(file));
    const isPlayable =
      options?.isPlayable ?? !!(await generateThumbnailFromUrl(source as string, file.contentType));
    const plan = planConversion(await inspectMedia(source, { signal: abortController.signal }), {
      isPlayable,
      canPlayCodec,
    });
    if (!plan || (options?.isAutomatic && (plan.type === "legacy" || plan.transcodesVideo))) {
      return "skipped";
    }

    states.set(file.id, { status: "queued", progress: 0 });
    await withWakeLock(() =>
      Promise.race([
        createRendition(file, source, plan, !isPlayable, abortController.signal),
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
