import { Dexie, type EntityTable } from "dexie";
import type { FileContentId, FileVariant } from "#lib/shared/service-worker.ts";

export interface FileCacheIndex {
  fileId: Uuid;
  cachedAt: Date;
  lastRetrievedAt: Date;
  size: number;
  totalSize: number;
  chunkCount: number;
  isComplete: boolean;
}

const cacheIndex = new Dexie("cacheIndex") as Dexie & {
  fileCache: EntityTable<FileCacheIndex, "fileId">;
  renditionCache: EntityTable<FileCacheIndex, "fileId">;
};

// Files were cached as single files before version 2
cacheIndex
  .version(2)
  .stores({
    fileCache: "fileId",
  })
  .upgrade(async (trx) => {
    await trx.table("fileCache").clear();
  });

cacheIndex.version(3).stores({
  renditionCache: "fileId",
});

// File IDs were integers before version 4
cacheIndex.version(4).upgrade(async (trx) => {
  await Promise.all([trx.table("fileCache").clear(), trx.table("renditionCache").clear()]);
});

const getTable = (variant: FileVariant) => {
  return variant === "rendition" ? cacheIndex.renditionCache : cacheIndex.fileCache;
};

export const getFileCacheIndex = async (variant: FileVariant) => {
  return await getTable(variant).toArray();
};

export const getFileCacheIndexOf = async ({ fileId, variant }: FileContentId) => {
  return await getTable(variant).get(fileId);
};

export const storeFileCacheIndex = async (variant: FileVariant, fileCacheIndex: FileCacheIndex) => {
  await getTable(variant).put(fileCacheIndex);
};

export const updateFileCacheRetrievedAt = async (
  { fileId, variant }: FileContentId,
  lastRetrievedAt: Date,
) => {
  await getTable(variant).update(fileId, { lastRetrievedAt });
};

export const deleteFileCacheIndex = async ({ fileId, variant }: FileContentId) => {
  await getTable(variant).delete(fileId);
};
