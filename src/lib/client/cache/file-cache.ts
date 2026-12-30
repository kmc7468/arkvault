import {
  deleteFileCacheIndex,
  getAllFileCacheIndexes,
  getFileCacheIndexesFromOldest,
  getFileCacheIndexOf,
  getStoredFileCacheLimit,
  storeFileCacheIndex,
  storeFileCacheLimit,
  updateFileCacheRetrievedAt,
  type FileCacheIndex,
} from "#lib/client/storage/indexed-db/cache-index.ts";
import {
  createWritable,
  deleteDirectory,
  deleteFile,
  deleteFilesInDirectory,
  getFile,
  listDirectoryNames,
  listFileNames,
  moveFile,
} from "#lib/client/storage/opfs.ts";
import { CHUNK_SIZE, getChunkCount } from "#lib/shared/format/index.ts";
import type { FileContentId, FileVariant } from "#lib/shared/service-worker.ts";

// Files are cached per `CHUNK_SIZE` of the plaintext, except that legacy files are a single chunk
// Shared with the service worker, so the index is always read from IndexedDB

export interface FileCacheLayout {
  totalSize: number;
  chunkCount: number;
}

const VARIANTS = ["original", "rendition"] as const satisfies FileVariant[];

const getVariantPath = (variant: FileVariant) => {
  return `/cache/${variant === "rendition" ? "rendition" : "file"}`;
};
const getDirectoryPath = ({ fileId, variant }: FileContentId) =>
  `${getVariantPath(variant)}/${fileId}`;
const getChunkPath = (contentId: FileContentId, chunkIndex: number) =>
  `${getDirectoryPath(contentId)}/${chunkIndex}`;

const getChunkSize = ({ totalSize, chunkCount }: FileCacheLayout, chunkIndex: number) => {
  return chunkCount === 1 ? totalSize : Math.min(CHUNK_SIZE, totalSize - chunkIndex * CHUNK_SIZE);
};

const GIB = 1024 ** 3;

export const FILE_CACHE_LIMITS = [5 * GIB, 16 * GIB, 32 * GIB, Infinity] as const;
const DEFAULT_FILE_CACHE_LIMIT = 16 * GIB;

export const getFileCacheLimit = async () => {
  return (await getStoredFileCacheLimit()) ?? DEFAULT_FILE_CACHE_LIMIT;
};

// Includes the caches of all users, as the limit does
export const getFileCacheSize = async () => {
  return (await getFileCacheIndexesFromOldest()).reduce((acc, { size }) => acc + size, 0);
};

// Resolves once the caches beyond the limit are deleted
export const setFileCacheLimit = async (limit: number) => {
  await storeFileCacheLimit(limit);
  await evictFileCaches();
};

const getLockName = (contentId: FileContentId) => `file-cache:${getDirectoryPath(contentId)}`;

// Prevents the cache from being evicted until the returned function is called
export const holdFileCache = (contentId: FileContentId) => {
  return new Promise<() => void>((resolve, reject) => {
    navigator.locks
      .request(
        getLockName(contentId),
        { mode: "shared" },
        () => new Promise<void>((release) => resolve(release)),
      )
      .catch(reject);
  });
};

const deleteContentCache = async (contentId: FileContentId) => {
  // The content first, as it is never evicted without the index
  await deleteDirectory(getDirectoryPath(contentId));
  await deleteFileCacheIndex(contentId);
};

let isEvictionScheduled = false;

// Returns the size of the deleted caches, which is at least `minSize` if possible
const evictFileCaches = async (minSize = 0) => {
  // Also requested by the service worker and other tabs
  return await navigator.locks.request("file-cache-eviction", async () => {
    isEvictionScheduled = false;

    const indexes = await getFileCacheIndexesFromOldest();
    const totalSize = indexes.reduce((acc, { size }) => acc + size, 0);
    let evictedSize = 0;
    for (const index of indexes) {
      // The limit may be raised in the meantime
      if (evictedSize >= minSize && totalSize - evictedSize <= (await getFileCacheLimit())) break;

      await navigator.locks.request(getLockName(index), { ifAvailable: true }, async (lock) => {
        if (!lock) return; // Being read or written

        try {
          await deleteContentCache(index);
          evictedSize += index.size;
        } catch (e) {
          console.error(e);
        }
      });
    }
    return evictedSize;
  });
};

export const scheduleFileCacheEviction = () => {
  if (isEvictionScheduled) return;
  isEvictionScheduled = true;
  evictFileCaches().catch(console.error);
};

// The storage may be filled before the limit is reached
const writeWithEviction = async (size: number, write: () => Promise<void>) => {
  try {
    await write();
  } catch (e) {
    const isStorageFull = e instanceof DOMException && e.name === "QuotaExceededError";
    if (!isStorageFull || (await evictFileCaches(size)) === 0) throw e;
    await write(); // Not repeated, as it may be filled by other apps
  }
};

// Combines the original files and their renditions
export const getFileCacheIndex = async (userId: Uuid) => {
  const indexes = new Map<Uuid, FileCacheIndex>();
  for (const index of await getAllFileCacheIndexes(userId)) {
    const other = indexes.get(index.fileId);
    indexes.set(
      index.fileId,
      other
        ? {
            ...other,
            lastRetrievedAt: new Date(
              Math.max(other.lastRetrievedAt.getTime(), index.lastRetrievedAt.getTime()),
            ),
            size: other.size + index.size,
            totalSize: other.totalSize + index.totalSize,
            chunkCount: other.chunkCount + index.chunkCount,
            isComplete: other.isComplete && index.isComplete,
          }
        : index,
    );
  }
  return [...indexes.values()];
};

export const getCachedChunkIndexes = async (contentId: FileContentId) => {
  const names = await listFileNames(getDirectoryPath(contentId));
  return new Set(names.filter((name) => /^\d+$/.test(name)).map(Number));
};

// The chunks may have been deleted without updating the index
export const isFileCached = async (contentId: FileContentId) => {
  const index = await getFileCacheIndexOf(contentId);
  return !!index?.isComplete && (await getCachedChunkIndexes(contentId)).size === index.chunkCount;
};

export const readCachedChunk = async (contentId: FileContentId, chunkIndex: number) => {
  return await getFile(getChunkPath(contentId, chunkIndex));
};

export const touchFileCache = async (contentId: FileContentId) => {
  await updateFileCacheRetrievedAt(contentId, new Date());
};

const updateIndex = async (userId: Uuid, contentId: FileContentId, layout: FileCacheLayout) => {
  const chunkIndexes = await getCachedChunkIndexes(contentId);
  const size = chunkIndexes
    .values()
    .filter((chunkIndex) => chunkIndex < layout.chunkCount)
    .reduce((size, chunkIndex) => size + getChunkSize(layout, chunkIndex), 0);
  const now = new Date();

  await storeFileCacheIndex({
    fileId: contentId.fileId,
    variant: contentId.variant,
    userId,
    cachedAt: (await getFileCacheIndexOf(contentId))?.cachedAt ?? now,
    lastRetrievedAt: now,
    size,
    totalSize: layout.totalSize,
    chunkCount: layout.chunkCount,
    isComplete: size === layout.totalSize,
  });
};

// Serialize writes of the same file to keep the index up-to-date
const writeQueues = new Map<string, Promise<unknown>>();

const enqueueWrite = <T>(contentId: FileContentId, write: () => Promise<T>) => {
  const key = getDirectoryPath(contentId);
  const result = (writeQueues.get(key) ?? Promise.resolve()).catch(() => {}).then(write);
  const settled = result.catch(() => {});
  writeQueues.set(key, settled);
  void settled.then(() => {
    if (writeQueues.get(key) === settled) {
      writeQueues.delete(key);
    }
  });
  return result;
};

// The caller must hold the cache, and schedule the eviction once all chunks are stored
export const storeCachedChunk = (
  userId: Uuid,
  contentId: FileContentId,
  chunkIndex: number,
  data: Uint8Array | Blob,
  layout: FileCacheLayout,
) => enqueueWrite(contentId, () => writeChunk(userId, contentId, chunkIndex, data, layout));

const writeChunk = async (
  userId: Uuid,
  contentId: FileContentId,
  chunkIndex: number,
  data: Uint8Array | Blob,
  layout: FileCacheLayout,
) => {
  // It would only evict the others
  if (layout.totalSize > (await getFileCacheLimit())) return;

  const path = getChunkPath(contentId, chunkIndex);
  const tempPath = `${path}.${crypto.randomUUID()}.tmp`;

  await writeWithEviction(data instanceof Blob ? data.size : data.byteLength, async () => {
    // Never expose incomplete chunks
    const writable = await createWritable(tempPath);
    try {
      await writable.write(data as FileSystemWriteChunkType);
      await writable.close();
      await moveFile(tempPath, path);
    } catch (e) {
      await writable.abort().catch(() => {});
      await deleteFile(tempPath).catch(() => {});
      throw e;
    }
  });

  await updateIndex(userId, contentId, layout);
};

const UPLOAD_CACHE_DIRECTORY = "/cache/upload";
const STALE_UPLOAD_CACHE_AGE = 24 * 3600 * 1000; // 24 hours

// Prefixed with the creation time to find stale ones
export const createUploadDirectoryPath = () => {
  return `${UPLOAD_CACHE_DIRECTORY}/${Date.now()}-${crypto.randomUUID()}`;
};

// Chunks are moved to the cache once the file id is known
export const createUploadFileCache = (userId: Uuid, totalSize: number) => {
  const layout = { totalSize, chunkCount: getChunkCount(totalSize) };
  const directoryPath = createUploadDirectoryPath();
  const writtenChunkIndexes = new Set<number>();
  let isFailed = false;

  const discard = async () => {
    isFailed = true;
    await deleteDirectory(directoryPath).catch(() => {});
  };

  return {
    // Caching errors shouldn't fail the upload
    async writeChunk(chunkIndex: number, data: ArrayBuffer) {
      if (isFailed) return;

      try {
        if (totalSize > (await getFileCacheLimit())) {
          await discard();
          return;
        }

        await writeWithEviction(data.byteLength, async () => {
          const writable = await createWritable(`${directoryPath}/${chunkIndex}`);
          await writable.write(data);
          await writable.close();
        });
        writtenChunkIndexes.add(chunkIndex);
      } catch (e) {
        console.error(e);
        await discard();
      }
    },
    async commit(contentId: FileContentId) {
      if (isFailed || writtenChunkIndexes.size !== layout.chunkCount) {
        await discard();
        return;
      }

      const releaseCache = await holdFileCache(contentId);
      try {
        await enqueueWrite(contentId, async () => {
          for (const chunkIndex of writtenChunkIndexes) {
            await moveFile(`${directoryPath}/${chunkIndex}`, getChunkPath(contentId, chunkIndex));
          }
          await updateIndex(userId, contentId, layout);
        });
      } finally {
        releaseCache();
        scheduleFileCacheEviction();
        await discard();
      }
    },
    discard,
  };
};

const deletionCounts = new Map<Uuid, number>();

// Counts only the deletions by this page
export const getFileCacheDeletionCount = (fileId: Uuid) => deletionCounts.get(fileId) ?? 0;

const DELETION_TIMEOUT_MS = 2000;

// Files can't be deleted while they are being written
const deleteReleasedContentCache = async (contentId: FileContentId) => {
  try {
    await navigator.locks.request(
      getLockName(contentId),
      { signal: AbortSignal.timeout(DELETION_TIMEOUT_MS) },
      () => deleteContentCache(contentId),
    );
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "TimeoutError")) throw e;
    // Paused videos hold it for long, but don't write anything
    await deleteContentCache(contentId);
  }
};

export const deleteFileCache = async (fileId: Uuid) => {
  await Promise.all(VARIANTS.map((variant) => deleteReleasedContentCache({ fileId, variant })));
  deletionCounts.set(fileId, getFileCacheDeletionCount(fileId) + 1);
};

export const cleanupFileCaches = async () => {
  scheduleFileCacheEviction();

  // Legacy caches directly under `/cache`
  await deleteFilesInDirectory("/cache");

  // Caches without an index are never evicted. They are left if terminated while writing the first
  // chunk, or from when file IDs were integers.
  const indexedPaths = new Set((await getFileCacheIndexesFromOldest()).map(getDirectoryPath));
  for (const variant of VARIANTS) {
    for (const name of await listDirectoryNames(getVariantPath(variant))) {
      const contentId = { fileId: name as Uuid, variant };
      if (indexedPaths.has(getDirectoryPath(contentId))) continue;

      await navigator.locks.request(getLockName(contentId), { ifAvailable: true }, async (lock) => {
        // May have been written in the meantime
        if (lock && !(await getFileCacheIndexOf(contentId))) {
          await deleteDirectory(getDirectoryPath(contentId));
        }
      });
    }
  }

  // Uploads might be in progress in other tabs
  for (const name of await listDirectoryNames(UPLOAD_CACHE_DIRECTORY)) {
    const createdAt = parseInt(name, 10);
    if (!(Date.now() - createdAt < STALE_UPLOAD_CACHE_AGE)) {
      await deleteDirectory(`${UPLOAD_CACHE_DIRECTORY}/${name}`);
    }
  }
};
