import { limitFunction } from "p-limit";
import { SvelteMap } from "svelte/reactivity";
import { isFileCached } from "#lib/client/cache/index.ts";
import { withWakeLock } from "#lib/client/wake-lock.ts";
import type { FileContentId } from "#lib/shared/service-worker.ts";
import { showToast } from "#lib/ui/index.ts";
import { createSpeedMeter } from "#lib/utils/speed-meter.ts";
import { trpc } from "#trpc/client.ts";
import { getFileStreamUrl, getVideoRenditionStreamUrl, type StreamableFile } from "./content.ts";
import { toFileInfo } from "./dto.ts";

// Files are cached by the service worker while they are read

export type CacheableFile = StreamableFile & { name: string };

export interface FileCachingState {
  id: Uuid;
  name: string;
  status: "queued" | "downloading" | "error";
  progress?: number;
  rate?: number;
}

interface Task {
  abortController: AbortController;
  promise: Promise<boolean>;
}

const REPORT_INTERVAL_MS = 200;

const states = new SvelteMap<Uuid, FileCachingState>();
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- Not used by components
const tasks = new Map<Uuid, Task>();

// Includes failed ones until they are cleared
export const getFileCachingStates = () => {
  return [...states.values()];
};

export const getCachingFiles = () => {
  return getFileCachingStates().filter(({ status }) => status !== "error");
};

export const clearFailedFileCachings = () => {
  for (const { id, status } of getFileCachingStates()) {
    if (status === "error") {
      states.delete(id);
    }
  }
};

export const cancelFileCaching = (fileId: Uuid) => {
  const task = tasks.get(fileId);
  if (task) {
    tasks.delete(fileId);
    states.delete(fileId);
    task.abortController.abort();
  }
};

// Prefers the rendition, as it is played instead of the original
const prepareContent = async (
  file: CacheableFile,
): Promise<{ contentId: FileContentId; url: string }> => {
  const renditionUrl = file.contentType.startsWith("video/")
    ? await getVideoRenditionStreamUrl(file)
    : null;
  return renditionUrl
    ? { contentId: { fileId: file.id, variant: "rendition" }, url: renditionUrl }
    : { contentId: { fileId: file.id, variant: "original" }, url: await getFileStreamUrl(file) };
};

const downloadToCache = limitFunction(
  async (file: CacheableFile, signal: AbortSignal) => {
    const { id, name } = file;
    signal.throwIfAborted();

    const { contentId, url } = await prepareContent(file);
    if (await isFileCached(contentId)) {
      signal.throwIfAborted();
      return;
    }

    // Without a range, the service worker reports it as a download by the user
    const res = await fetch(url, { headers: { Range: "bytes=0-" }, signal });
    if (!res.ok || !res.body) {
      throw new Error("Failed to load the file");
    }
    signal.throwIfAborted();

    const total = Number(res.headers.get("Content-Length"));
    const measureSpeed = createSpeedMeter();
    let loaded = 0;
    let lastReportedAt = 0;
    states.set(id, { id, name, status: "downloading" });

    for await (const { byteLength } of res.body) {
      signal.throwIfAborted();

      loaded += byteLength;
      if (Date.now() - lastReportedAt >= REPORT_INTERVAL_MS) {
        lastReportedAt = Date.now();
        states.set(id, {
          id,
          name,
          status: "downloading",
          progress: loaded / total,
          rate: measureSpeed(loaded),
        });
      }
    }

    const isCached = await isFileCached(contentId);
    signal.throwIfAborted();
    if (!isCached) {
      // Probably out of storage, so the others would be downloaded in vain
      [...tasks.keys()].filter((otherId) => otherId !== id).forEach(cancelFileCaching);
      throw new Error("Failed to store the file");
    }
  },
  { concurrency: 2 },
);

// Returns `false` if canceled
const requestFileCaching = (file: CacheableFile) => {
  const { id, name } = file;
  const existingTask = tasks.get(id);
  if (existingTask) return existingTask.promise;

  const abortController = new AbortController();
  const { signal } = abortController;
  states.set(id, { id, name, status: "queued" });

  const promise = withWakeLock(() => downloadToCache(file, signal)).then(
    () => {
      tasks.delete(id);
      states.delete(id);
      return true;
    },
    (e) => {
      if (signal.aborted) return false; // May have been requested again

      tasks.delete(id);
      states.set(id, { id, name, status: "error" });
      throw e;
    },
  );
  tasks.set(id, { abortController, promise });
  return promise;
};

export const cacheFile = async (file: CacheableFile) => {
  if (await requestFileCaching(file)) {
    showToast("파일을 캐시했어요.");
  }
};

export const cacheDirectory = async (directoryId: Uuid) => {
  const { files } = await trpc.search.search.query({ ancestor: directoryId });
  if (files.length === 0) {
    showToast("캐시할 파일이 없어요.");
    return;
  }

  const infos = await Promise.all(files.map(toFileInfo));
  const results = await Promise.allSettled(infos.map(requestFileCaching));

  const errors = results.filter((result) => result.status === "rejected");
  const cachedCount = results.filter(
    (result) => result.status === "fulfilled" && result.value,
  ).length;
  if (errors.length > 0) {
    errors.forEach(({ reason }) => console.error(reason));
    showToast(`${files.length - cachedCount}개 파일을 캐시하지 못했어요.`);
  } else if (cachedCount === files.length) {
    showToast("폴더를 캐시했어요.");
  }
};
