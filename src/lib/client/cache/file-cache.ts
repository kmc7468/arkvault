import {
  deleteFileCacheIndex,
  getAllFileCacheIndexes,
  getFileCacheIndexOf,
  storeFileCacheIndex,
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
import type { FileContentId } from "#lib/shared/service-worker.ts";

// Files are cached per `CHUNK_SIZE` of the plaintext, except that legacy files are a single chunk
// Shared with the service worker, so the index is always read from IndexedDB

export interface FileCacheLayout {
  totalSize: number;
  chunkCount: number;
}

const getDirectoryPath = ({ fileId, variant }: FileContentId) => {
  return `/cache/${variant === "rendition" ? "rendition" : "file"}/${fileId}`;
};
const getChunkPath = (contentId: FileContentId, chunkIndex: number) =>
  `${getDirectoryPath(contentId)}/${chunkIndex}`;

const getChunkSize = ({ totalSize, chunkCount }: FileCacheLayout, chunkIndex: number) => {
  return chunkCount === 1 ? totalSize : Math.min(CHUNK_SIZE, totalSize - chunkIndex * CHUNK_SIZE);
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
  const path = getChunkPath(contentId, chunkIndex);
  const tempPath = `${path}.${crypto.randomUUID()}.tmp`;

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
        const writable = await createWritable(`${directoryPath}/${chunkIndex}`);
        await writable.write(data);
        await writable.close();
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

      await enqueueWrite(contentId, async () => {
        for (const chunkIndex of writtenChunkIndexes) {
          await moveFile(`${directoryPath}/${chunkIndex}`, getChunkPath(contentId, chunkIndex));
        }
        await updateIndex(userId, contentId, layout);
      }).finally(discard);
    },
    discard,
  };
};

const deletionCounts = new Map<Uuid, number>();

// Counts only the deletions by this page
export const getFileCacheDeletionCount = (fileId: Uuid) => deletionCounts.get(fileId) ?? 0;

export const deleteFileCache = async (fileId: Uuid) => {
  for (const variant of ["original", "rendition"] as const) {
    await deleteFileCacheIndex({ fileId, variant });
    await deleteDirectory(getDirectoryPath({ fileId, variant }));
  }
  deletionCounts.set(fileId, getFileCacheDeletionCount(fileId) + 1);
};

export const cleanupFileCaches = async () => {
  // Legacy caches directly under `/cache`
  await deleteFilesInDirectory("/cache");

  // Caches from when file IDs were integers
  for (const path of ["/cache/file", "/cache/rendition"]) {
    for (const name of await listDirectoryNames(path)) {
      if (/^\d+$/.test(name)) {
        await deleteDirectory(`${path}/${name}`);
      }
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
