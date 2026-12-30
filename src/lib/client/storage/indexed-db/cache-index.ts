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

interface CacheSetting {
  key: "fileCacheLimit";
  value: number;
}

// Not split by users, as the service worker reads the caches without knowing the user
const cacheIndex = new Dexie("CacheIndex") as Dexie & {
  fileCache: Table<FileCacheIndex, [Uuid, FileVariant]>;
  thumbnailCache: Table<ThumbnailCacheIndex, Uuid>;
  setting: Table<CacheSetting, CacheSetting["key"]>;
};

cacheIndex.version(1).stores({
  fileCache: "[fileId+variant], userId",
  thumbnailCache: "fileId, userId",
});

// Existing rows are indexed without an upgrade
cacheIndex.version(2).stores({
  fileCache: "[fileId+variant], userId, lastRetrievedAt",
  setting: "key",
});

export const getAllFileCacheIndexes = async (userId: Uuid) => {
  return await cacheIndex.fileCache.where({ userId }).toArray();
};

// Includes those of all users, as they share the storage
export const getFileCacheIndexesFromOldest = async () => {
  return await cacheIndex.fileCache.orderBy("lastRetrievedAt").toArray();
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

// In IndexedDB, as the service worker can't access `localStorage`
export const getStoredFileCacheLimit = async () => {
  return (await cacheIndex.setting.get("fileCacheLimit"))?.value;
};

export const storeFileCacheLimit = async (limit: number) => {
  await cacheIndex.setting.put({ key: "fileCacheLimit", value: limit });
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
