import * as IndexedDB from "#lib/client/storage/indexed-db/index.ts";
import { isTRPCClientError, trpc } from "#trpc/client.ts";
import { FilesystemCache } from "./cache.svelte.ts";
import { invalidateFile } from "./file.ts";
import { toCategoryInfo, toFileInfo } from "./dto.ts";
import { encryptName, generateEntryKeys } from "./metadata.ts";
import { useResource } from "./resource.svelte.ts";
import type { CategoryInfo, DataKey, LocalCategoryInfo, MaybeCategoryInfo } from "./types.ts";

const cache = new FilesystemCache<CategoryId, MaybeCategoryInfo>({
  async fetchFromIndexedDB(id) {
    const [category, preference, subCategories] = await Promise.all([
      id !== "root" ? IndexedDB.getCategoryInfo(id) : undefined,
      id !== "root" ? IndexedDB.getCategoryPreference(id) : undefined,
      IndexedDB.getCategoryInfos(id),
    ]);

    if (id === "root") {
      return {
        id,
        exists: true,
        subCategories,
      };
    } else if (category) {
      const categoryFiles = category.files ?? [];
      const files = await IndexedDB.bulkGetFileInfos(categoryFiles.map(({ id }) => id));
      return {
        id,
        exists: true,
        parentId: category.parentId,
        name: category.name,
        subCategories,
        files: files.flatMap((file, i) =>
          file ? [{ ...file, isRecursive: categoryFiles[i]!.isRecursive }] : [],
        ),
        isFileRecursive: preference?.isFileRecursive ?? false,
      };
    }
  },

  async fetchFromServer(id) {
    try {
      const category = await trpc.category.get.query({ id, recurse: true });
      const [subCategories, files, metadata] = await Promise.all([
        Promise.all(category.subCategories.map(toCategoryInfo)),
        Promise.all(
          (category.files ?? []).map(async (file) => ({
            ...(await toFileInfo(file)),
            isRecursive: file.isRecursive,
          })),
        ),
        category.metadata && toCategoryInfo(category.metadata),
      ]);

      // May have been changed during the request
      const preference = id !== "root" ? await IndexedDB.getCategoryPreference(id) : undefined;
      return storeToIndexedDB(
        metadata
          ? {
              ...metadata,
              subCategories,
              files,
              isFileRecursive: preference?.isFileRecursive ?? false,
            }
          : { id: "root", subCategories },
      );
    } catch (e) {
      if (isTRPCClientError(e) && e.data?.code === "NOT_FOUND") {
        await IndexedDB.deleteCategoryInfo(id as Uuid);
        return { id, exists: false };
      }
      throw e;
    }
  },
});

const storeToIndexedDB = (info: CategoryInfo) => {
  void IndexedDB.storeCategoryListing(info, info.subCategories, info.files ?? []);
  return { ...info, exists: true as const };
};

export const getCategoryInfo = (id: CategoryId) => {
  return cache.get(id);
};

export const useCategory = (getId: () => CategoryId) => {
  return useResource(getId, (id) => getCategoryInfo(id));
};

export const invalidateCategory = (id: CategoryId) => {
  cache.invalidate(id);
};

export const createCategory = async (parentId: CategoryId, name: string) => {
  await trpc.category.create.mutate({ parent: parentId, ...(await generateEntryKeys(name)) });
  invalidateCategory(parentId);
};

export const renameCategory = async (
  category: { id: Uuid; parentId: CategoryId; dataKey?: DataKey },
  newName: string,
) => {
  if (!category.dataKey) {
    throw new Error("Data key not loaded");
  }

  await trpc.category.rename.mutate({
    id: category.id,
    dekVersion: category.dataKey.version,
    ...(await encryptName(newName, category.dataKey.key)),
  });
  invalidateCategory(category.parentId);
  invalidateCategory(category.id);
};

export const deleteCategory = async (category: { id: Uuid; parentId: CategoryId }) => {
  await trpc.category.delete.mutate({ id: category.id });
  cache.evict(category.id);
  void IndexedDB.deleteCategoryInfo(category.id);
  invalidateCategory(category.parentId);
};

export const addFileToCategory = async (fileId: Uuid, categoryId: Uuid) => {
  await trpc.category.addFile.mutate({ id: categoryId, file: fileId });
  invalidateFile(fileId);
  invalidateCategory(categoryId);
};

export const removeFileFromCategory = async (fileId: Uuid, categoryId: Uuid) => {
  await trpc.category.removeFile.mutate({ id: categoryId, file: fileId });
  invalidateFile(fileId);
  invalidateCategory(categoryId);
};

// Local preference
export const setCategoryFileRecursive = async (category: LocalCategoryInfo, value: boolean) => {
  category.isFileRecursive = value;
  await IndexedDB.storeCategoryPreference({ id: category.id, isFileRecursive: value });
};
