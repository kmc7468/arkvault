import {
  deleteFileCacheIndex,
  getFileCacheIndex as getAllFileCacheIndexes,
  getFileCacheIndexOf,
  storeFileCacheIndex,
  updateFileCacheRetrievedAt,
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

// Files are cached per `CHUNK_SIZE` of the plaintext, except that legacy files are a single chunk
// Shared with the service worker, so the index is always read from IndexedDB

export interface FileCacheLayout {
  totalSize: number;
  chunkCount: number;
}

const getDirectoryPath = (fileId: number) => `/cache/file/${fileId}`;
const getChunkPath = (fileId: number, chunkIndex: number) =>
  `${getDirectoryPath(fileId)}/${chunkIndex}`;

const getChunkSize = ({ totalSize, chunkCount }: FileCacheLayout, chunkIndex: number) => {
  return chunkCount === 1 ? totalSize : Math.min(CHUNK_SIZE, totalSize - chunkIndex * CHUNK_SIZE);
};

export const getFileCacheIndex = async () => {
  return await getAllFileCacheIndexes();
};

export const getCachedChunkIndexes = async (fileId: number) => {
  const names = await listFileNames(getDirectoryPath(fileId));
  return new Set(names.filter((name) => /^\d+$/.test(name)).map(Number));
};

export const readCachedChunk = async (fileId: number, chunkIndex: number) => {
  return await getFile(getChunkPath(fileId, chunkIndex));
};

export const touchFileCache = async (fileId: number) => {
  await updateFileCacheRetrievedAt(fileId, new Date());
};

const updateIndex = async (fileId: number, layout: FileCacheLayout) => {
  const chunkIndexes = await getCachedChunkIndexes(fileId);
  const size = chunkIndexes
    .values()
    .filter((chunkIndex) => chunkIndex < layout.chunkCount)
    .reduce((size, chunkIndex) => size + getChunkSize(layout, chunkIndex), 0);
  const now = new Date();

  await storeFileCacheIndex({
    fileId,
    cachedAt: (await getFileCacheIndexOf(fileId))?.cachedAt ?? now,
    lastRetrievedAt: now,
    size,
    totalSize: layout.totalSize,
    chunkCount: layout.chunkCount,
    isComplete: size === layout.totalSize,
  });
};

// Serialize writes of the same file to keep the index up-to-date
const writeQueues = new Map<number, Promise<unknown>>();

const enqueueWrite = <T>(fileId: number, write: () => Promise<T>) => {
  const result = (writeQueues.get(fileId) ?? Promise.resolve()).catch(() => {}).then(write);
  const settled = result.catch(() => {});
  writeQueues.set(fileId, settled);
  void settled.then(() => {
    if (writeQueues.get(fileId) === settled) {
      writeQueues.delete(fileId);
    }
  });
  return result;
};

export const storeCachedChunk = (
  fileId: number,
  chunkIndex: number,
  data: Uint8Array | Blob,
  layout: FileCacheLayout,
) => enqueueWrite(fileId, () => writeChunk(fileId, chunkIndex, data, layout));

const writeChunk = async (
  fileId: number,
  chunkIndex: number,
  data: Uint8Array | Blob,
  layout: FileCacheLayout,
) => {
  const path = getChunkPath(fileId, chunkIndex);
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

  await updateIndex(fileId, layout);
};

const UPLOAD_CACHE_DIRECTORY = "/cache/upload";
const STALE_UPLOAD_CACHE_AGE = 24 * 3600 * 1000; // 24 hours

// Chunks are moved to the cache once the file id is known
export const createUploadFileCache = (totalSize: number) => {
  const layout = { totalSize, chunkCount: getChunkCount(totalSize) };
  // Prefixed with the creation time to find stale ones
  const directoryPath = `${UPLOAD_CACHE_DIRECTORY}/${Date.now()}-${crypto.randomUUID()}`;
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
    async commit(fileId: number) {
      if (isFailed || writtenChunkIndexes.size !== layout.chunkCount) {
        await discard();
        return;
      }

      await enqueueWrite(fileId, async () => {
        for (const chunkIndex of writtenChunkIndexes) {
          await moveFile(`${directoryPath}/${chunkIndex}`, getChunkPath(fileId, chunkIndex));
        }
        await updateIndex(fileId, layout);
      }).finally(discard);
    },
    discard,
  };
};

export const deleteFileCache = async (fileId: number) => {
  await deleteFileCacheIndex(fileId);
  await deleteDirectory(getDirectoryPath(fileId));
};

export const cleanupFileCaches = async () => {
  // Legacy caches directly under `/cache`
  await deleteFilesInDirectory("/cache");

  // Uploads might be in progress in other tabs
  for (const name of await listDirectoryNames(UPLOAD_CACHE_DIRECTORY)) {
    const createdAt = parseInt(name, 10);
    if (!(Date.now() - createdAt < STALE_UPLOAD_CACHE_AGE)) {
      await deleteDirectory(`${UPLOAD_CACHE_DIRECTORY}/${name}`);
    }
  }
};
