import { deleteFileCache, deleteFileThumbnailCache } from "#lib/client/cache/index.ts";
import * as IndexedDB from "#lib/client/storage/indexed-db/index.ts";
import { isTRPCClientError, trpc } from "#trpc/client.ts";
import { FilesystemCache } from "./cache.svelte.ts";
import { invalidateDirectory } from "./directory.ts";
import { toFileInfo, toFileWithCategoriesInfo, type FileDto } from "./dto.ts";
import { encryptName } from "./metadata.ts";
import { cancelRendition } from "./rendition.svelte.ts";
import { useResource } from "./resource.svelte.ts";
import type { DataKey, FileInfo, MaybeFileInfo } from "./types.ts";

const toLocalFileInfos = async (
  files: Awaited<ReturnType<typeof IndexedDB.getAllFileInfos>>,
): Promise<Map<number, MaybeFileInfo>> => {
  const categoryIds = new Set(files.flatMap(({ categoryIds }) => categoryIds ?? []));
  const categories = new Map(
    (await IndexedDB.bulkGetCategoryInfos([...categoryIds]))
      .filter((category) => !!category)
      .map(({ id, parentId, name }) => [id, { id, parentId, name }]),
  );
  return new Map(
    files.map((file) => [
      file.id,
      {
        ...file,
        exists: true as const,
        // Categories may have been deleted
        categories: (file.categoryIds ?? [])
          .map((id) => categories.get(id))
          .filter((category) => !!category),
      },
    ]),
  );
};

const cache = new FilesystemCache<number, MaybeFileInfo>({
  async fetchFromIndexedDB(id) {
    const file = await IndexedDB.getFileInfo(id);
    return file && (await toLocalFileInfos([file])).get(id);
  },

  async fetchFromServer(id) {
    try {
      return storeToIndexedDB(await toFileWithCategoriesInfo(await trpc.file.get.query({ id })));
    } catch (e) {
      if (isTRPCClientError(e) && e.data?.code === "NOT_FOUND") {
        await IndexedDB.deleteFileInfo(id);
        return { id, exists: false as const };
      }
      throw e;
    }
  },

  async bulkFetchFromIndexedDB(ids) {
    const files = await IndexedDB.bulkGetFileInfos([...ids]);
    return await toLocalFileInfos(files.filter((file) => !!file));
  },

  async bulkFetchFromServer(ids) {
    const idsArray = [...ids.keys()];

    const filesRaw = await trpc.file.bulkGet.query({ ids: idsArray });
    const files = await Promise.all(filesRaw.map(toFileWithCategoriesInfo));

    const existingIds = new Set(filesRaw.map(({ id }) => id));
    const deletedIds = idsArray.filter((id) => !existingIds.has(id));

    void IndexedDB.bulkDeleteFileInfos(deletedIds);
    return new Map<number, MaybeFileInfo>([
      ...bulkStoreToIndexedDB(files),
      ...deletedIds.map((id) => [id, { id, exists: false }] as const),
    ]);
  },
});

const storeToIndexedDB = (info: FileInfo) => {
  void IndexedDB.storeFileInfo({
    ...info,
    categoryIds: info.categories.map(({ id }) => id),
  });

  info.categories.forEach((category) => {
    void IndexedDB.storeCategoryInfo(category);
  });

  return { ...info, exists: true as const };
};

const bulkStoreToIndexedDB = (infos: FileInfo[]) => {
  // TODO: Bulk Upsert
  infos.forEach((info) => {
    void IndexedDB.storeFileInfo({
      ...info,
      categoryIds: info.categories.map(({ id }) => id),
    });
  });

  // TODO: Bulk Upsert
  new Map(
    infos.flatMap(({ categories }) => categories).map((category) => [category.id, category]),
  ).forEach((category) => {
    void IndexedDB.storeCategoryInfo(category);
  });

  return infos.map((info) => [info.id, { ...info, exists: true }] as const);
};

export const getFileInfo = (id: number, options?: { serverResponse?: FileDto }) => {
  const serverResponse = options?.serverResponse;
  return cache.get(id, {
    fetchFromServer:
      serverResponse &&
      (async (cachedValue) =>
        storeToIndexedDB({
          categories: [],
          ...cachedValue,
          ...(await toFileInfo(serverResponse)),
        })),
  });
};

export const bulkGetFileInfo = (ids: number[]) => {
  return cache.bulkGet(new Set(ids));
};

// Returns the files known to this device, which may be outdated
export const getLocalFileInfos = async () => {
  return [...cache.prime(await toLocalFileInfos(await IndexedDB.getAllFileInfos())).values()];
};

// Returns the latest list of files, and updates `localFiles` in place
export const syncFileInfos = async (localFiles: MaybeFileInfo[]) => {
  const ids = await trpc.file.list.query();

  const validIds = new Set(ids);
  const deletedIds = localFiles.map(({ id }) => id).filter((id) => !validIds.has(id));
  deletedIds.forEach((id) => cache.evict(id));
  void IndexedDB.bulkDeleteFileInfos(deletedIds);

  return [...(await bulkGetFileInfo(ids)).values()];
};

export const useFile = (getId: () => number) => {
  return useResource(getId, (id) => getFileInfo(id));
};

// Doesn't request files already loaded from the server again, as there can be a lot of them
export const useLoadedFile = (getId: () => number) => {
  return useResource(getId, (id) => {
    const file = cache.peek(id);
    return file?.dataKey ? file : getFileInfo(id); // The key isn't stored locally
  });
};

export const invalidateFile = (id: number) => {
  cache.invalidate(id);
};

export const renameFile = async (
  file: { id: number; parentId: DirectoryId; dataKey?: DataKey },
  newName: string,
) => {
  if (!file.dataKey) {
    throw new Error("Data key not loaded");
  }

  await trpc.file.rename.mutate({
    id: file.id,
    dekVersion: file.dataKey.version,
    ...(await encryptName(newName, file.dataKey.key)),
  });
  invalidateDirectory(file.parentId);
  invalidateFile(file.id);
};

export const deleteFile = async (file: { id: number; parentId: DirectoryId }) => {
  await trpc.file.delete.mutate({ id: file.id });
  cancelRendition(file.id);
  cache.evict(file.id);
  invalidateDirectory(file.parentId);

  await Promise.all([deleteFileCache(file.id), deleteFileThumbnailCache(file.id)]);
};

export const setFileFavorite = async (
  file: { id: number; parentId: DirectoryId },
  isFavorite: boolean,
) => {
  if (isFavorite) {
    await trpc.favorites.addFile.mutate({ id: file.id });
  } else {
    await trpc.favorites.removeFile.mutate({ id: file.id });
  }
  invalidateDirectory(file.parentId);
  invalidateFile(file.id);
};

export const getRecentMediaFileInfos = async (limit: number) => {
  const files = (await IndexedDB.getAllFileInfos())
    .filter(
      ({ contentType }) => contentType.startsWith("image/") || contentType.startsWith("video/"),
    )
    .sort(
      (a, b) =>
        (b.createdAt ?? b.lastModifiedAt).getTime() - (a.createdAt ?? a.lastModifiedAt).getTime(),
    )
    .slice(0, limit);
  return [...cache.prime(await toLocalFileInfos(files)).values()].filter((file) => file.exists);
};
