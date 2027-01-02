import { limitFunction } from "p-limit";
import { SvelteMap } from "svelte/reactivity";
import {
  getFileCacheLimit,
  holdFileCache,
  isFileCached,
  scheduleFileCacheEviction,
  touchFileCache,
} from "#lib/client/cache/index.ts";
import { getFileCacheIndexOf } from "#lib/client/storage/indexed-db/index.ts";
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

// Files requested together must not evict each other
class Batch {
  size = 0;
  isFull = false;
  private readonly releases: (() => void)[] = [];

  hold(releaseCache: () => void) {
    this.releases.push(releaseCache);
  }

  finish() {
    this.releases.forEach((release) => release());
    scheduleFileCacheEviction(); // Might have been skipped because of this
  }
}

interface Task {
  abortController: AbortController;
  promise: Promise<boolean>;
}

const REPORT_INTERVAL_MS = 200;

class CacheLimitError extends Error {
  constructor() {
    super("Cache limit exceeded");
  }
}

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

const reserveSpace = async (batch: Batch, size: number) => {
  const limit = await getFileCacheLimit();
  if (size > limit) {
    throw new CacheLimitError(); // The others may be smaller
  } else if (batch.size + size > limit) {
    batch.isFull = true;
    throw new CacheLimitError();
  }
  batch.size += size;
};

const downloadContent = async (
  file: CacheableFile,
  contentId: FileContentId,
  url: string,
  batch: Batch,
  signal: AbortSignal,
) => {
  const { id, name } = file;

  // Without a range, the service worker reports it as a download by the user
  const res = await fetch(url, { headers: { Range: "bytes=0-" }, signal });
  if (!res.ok || !res.body) {
    throw new Error("Failed to load the file");
  }

  const total = Number(res.headers.get("Content-Length"));
  try {
    await reserveSpace(batch, total);
  } catch (e) {
    await res.body.cancel();
    throw e;
  }
  signal.throwIfAborted();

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

  if (!(await isFileCached(contentId))) {
    signal.throwIfAborted();
    // Probably out of storage, so the others would be downloaded in vain
    [...tasks.keys()].filter((otherId) => otherId !== id).forEach(cancelFileCaching);
    throw new Error("Failed to store the file");
  }
};

const ensureCached = limitFunction(
  async (file: CacheableFile, batch: Batch, signal: AbortSignal) => {
    signal.throwIfAborted();

    const { contentId, url } = await prepareContent(file);
    const releaseCache = await holdFileCache(contentId);
    try {
      if (await isFileCached(contentId)) {
        await reserveSpace(batch, (await getFileCacheIndexOf(contentId))!.size);
        await touchFileCache(contentId);
      } else if (batch.isFull) {
        throw new CacheLimitError();
      } else {
        await downloadContent(file, contentId, url, batch, signal);
      }
      signal.throwIfAborted();
      batch.hold(releaseCache);
    } catch (e) {
      releaseCache();
      scheduleFileCacheEviction(); // Might have been skipped because of this
      throw e;
    }
  },
  { concurrency: 2 },
);

// Returns `false` if canceled
const requestFileCaching = (file: CacheableFile, batch: Batch) => {
  const { id, name } = file;
  const existingTask = tasks.get(id);
  if (existingTask) return existingTask.promise;

  const abortController = new AbortController();
  const { signal } = abortController;
  states.set(id, { id, name, status: "queued" });

  const promise = withWakeLock(() => ensureCached(file, batch, signal)).then(
    () => {
      tasks.delete(id);
      states.delete(id);
      return true;
    },
    (e) => {
      if (signal.aborted) return false; // May have been requested again

      tasks.delete(id);
      if (e instanceof CacheLimitError) {
        states.delete(id);
      } else {
        states.set(id, { id, name, status: "error" });
      }
      throw e;
    },
  );
  tasks.set(id, { abortController, promise });
  return promise;
};

export const cacheFile = async (file: CacheableFile) => {
  const batch = new Batch();
  try {
    if (await requestFileCaching(file, batch)) {
      showToast("파일을 앱에 보관했어요.");
    }
  } catch (e) {
    if (!(e instanceof CacheLimitError)) throw e;
    showToast("용량 제한보다 큰 파일은 앱에 보관할 수 없어요.");
  } finally {
    batch.finish();
  }
};

export const cacheDirectory = async (directoryId: Uuid) => {
  const { files } = await trpc.search.search.query({ ancestor: directoryId });
  if (files.length === 0) {
    showToast("앱에 보관할 파일이 없어요.");
    return;
  }

  const infos = await Promise.all(files.map(toFileInfo));
  const batch = new Batch();
  const results = await Promise.allSettled(infos.map((info) => requestFileCaching(info, batch)));
  batch.finish();

  const errors = results
    .filter((result) => result.status === "rejected")
    .map(({ reason }) => reason as unknown);
  const cachedCount = results.filter(
    (result) => result.status === "fulfilled" && result.value,
  ).length;
  if (errors.length > 0) {
    errors.filter((e) => !(e instanceof CacheLimitError)).forEach((e) => console.error(e));
    const uncachedCount = files.length - cachedCount;
    showToast(
      errors.every((e) => e instanceof CacheLimitError)
        ? `용량 제한 때문에 ${uncachedCount}개 파일을 앱에 보관하지 못했어요.`
        : `${uncachedCount}개 파일을 앱에 보관하지 못했어요.`,
    );
  } else if (cachedCount === files.length) {
    showToast("폴더를 앱에 보관했어요.");
  }
};
