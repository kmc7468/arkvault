import { Dexie, type Table } from "dexie";
import type { FileContentId, FileVariant } from "#lib/shared/service-worker.ts";

export interface FileCacheIndex extends FileContentId {
  userId: Uuid;
  cachedAt: Date;
  lastRetrievedAt: Date;
  size: number;
  totalSize: number;
  chunkCount: number;
  isComplete: boolean;
}

// Not read yet, but tells which of the cached thumbnails are outdated once changes are synced
interface ThumbnailCacheIndex {
  fileId: Uuid;
  userId: Uuid;
  updatedAt: Date; // By the clock of the server
}

// Not split by users, as the service worker reads the caches without knowing the user
const cacheIndex = new Dexie("CacheIndex") as Dexie & {
  fileCache: Table<FileCacheIndex, [Uuid, FileVariant]>;
  thumbnailCache: Table<ThumbnailCacheIndex, Uuid>;
};

cacheIndex.version(1).stores({
  fileCache: "[fileId+variant], userId",
  thumbnailCache: "fileId, userId",
});

export const getAllFileCacheIndexes = async (userId: Uuid) => {
  return await cacheIndex.fileCache.where({ userId }).toArray();
};

export const getFileCacheIndexOf = async ({ fileId, variant }: FileContentId) => {
  return await cacheIndex.fileCache.get([fileId, variant]);
};

export const storeFileCacheIndex = async (fileCacheIndex: FileCacheIndex) => {
  await cacheIndex.fileCache.put(fileCacheIndex);
};

export const updateFileCacheRetrievedAt = async (
  { fileId, variant }: FileContentId,
  lastRetrievedAt: Date,
) => {
  await cacheIndex.fileCache.update([fileId, variant], { lastRetrievedAt });
};

export const deleteFileCacheIndex = async ({ fileId, variant }: FileContentId) => {
  await cacheIndex.fileCache.delete([fileId, variant]);
};

export const storeThumbnailCacheIndex = async (thumbnailCacheIndex: ThumbnailCacheIndex) => {
  await cacheIndex.thumbnailCache.put(thumbnailCacheIndex);
};

export const deleteThumbnailCacheIndex = async (fileId: Uuid) => {
  await cacheIndex.thumbnailCache.delete(fileId);
};

export const deleteAllThumbnailCacheIndexes = async (userId: Uuid) => {
  await cacheIndex.thumbnailCache.where({ userId }).delete();
};
