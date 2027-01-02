import { Dexie, type Table } from "dexie";

interface DirectoryInfo {
  id: Uuid;
  parentId: DirectoryId;
  name: string;
  isFavorite: boolean;
}

interface FileInfo {
  id: Uuid;
  parentId: DirectoryId;
  name: string;
  contentType: string;
  createdAt?: Date;
  lastModifiedAt: Date;
  mediaDate?: Date; // Only for images and videos
  categoryIds?: Uuid[];
  isFavorite: boolean;
}

interface CategoryInfo {
  id: Uuid;
  parentId: CategoryId;
  name: string;
  files?: { id: Uuid; isRecursive: boolean }[];
}

// Unlike the others, it can't be restored from the server
interface CategoryPreference {
  id: Uuid;
  isFileRecursive: boolean;
}

const createFilesystem = (userId: Uuid) => {
  const filesystem = new Dexie(`Filesystem-${userId}`) as Dexie & {
    directory: Table<DirectoryInfo, Uuid>;
    file: Table<FileInfo, Uuid>;
    category: Table<CategoryInfo, Uuid>;
    categoryPreference: Table<CategoryPreference, Uuid>;
  };

  filesystem.version(1).stores({
    directory: "id, parentId",
    file: "id, parentId, mediaDate",
    category: "id, parentId",
    categoryPreference: "id",
  });

  return filesystem;
};

let filesystem: ReturnType<typeof createFilesystem> | undefined;

export const openFilesystem = (userId: Uuid) => {
  filesystem?.close();
  filesystem = createFilesystem(userId);
};

const getFilesystem = () => {
  if (!filesystem) {
    throw new Error("Filesystem not opened");
  }
  return filesystem;
};

const toDirectoryRow = ({ id, parentId, name, isFavorite }: DirectoryInfo): DirectoryInfo => ({
  id,
  parentId,
  name,
  isFavorite,
});

const toFileRow = (file: Omit<FileInfo, "mediaDate">): FileInfo => {
  const isMedia = file.contentType.startsWith("image/") || file.contentType.startsWith("video/");
  return {
    id: file.id,
    parentId: file.parentId,
    name: file.name,
    contentType: file.contentType,
    createdAt: file.createdAt,
    lastModifiedAt: file.lastModifiedAt,
    mediaDate: isMedia ? (file.createdAt ?? file.lastModifiedAt) : undefined,
    ...(file.categoryIds && { categoryIds: file.categoryIds }),
    isFavorite: file.isFavorite,
  };
};

const toCategoryRow = ({ id, parentId, name, files }: CategoryInfo): CategoryInfo => ({
  id,
  parentId,
  name,
  ...(files && { files: files.map(({ id, isRecursive }) => ({ id, isRecursive })) }),
});

// Listings don't have all of the fields, so the missing ones must be kept
const mergeRows = async <T extends { id: Uuid }>(table: Table<T, Uuid>, rows: T[]) => {
  const oldRows = await table.bulkGet(rows.map(({ id }) => id));
  await table.bulkPut(rows.map((row, i) => ({ ...oldRows[i], ...row })));
};

const deleteDirectoryTrees = async (directoryIds: Uuid[]) => {
  const { directory, file } = getFilesystem();
  let ids = directoryIds;
  while (ids.length > 0) {
    await directory.bulkDelete(ids);
    await file.where("parentId").anyOf(ids).delete();
    ids = await directory.where("parentId").anyOf(ids).primaryKeys();
  }
};

const deleteCategoryTrees = async (categoryIds: Uuid[]) => {
  const { category, categoryPreference } = getFilesystem();
  let ids = categoryIds;
  while (ids.length > 0) {
    await category.bulkDelete(ids);
    await categoryPreference.bulkDelete(ids);
    ids = await category.where("parentId").anyOf(ids).primaryKeys();
  }
};

export const getDirectoryInfos = async (parentId: DirectoryId) => {
  return await getFilesystem().directory.where({ parentId }).toArray();
};

export const getDirectoryInfo = async (id: Uuid) => {
  return await getFilesystem().directory.get(id);
};

export const storeDirectoryInfo = async (directoryInfo: DirectoryInfo) => {
  await getFilesystem().directory.put(toDirectoryRow(directoryInfo));
};

// Entries missing from the listing have been deleted
export const storeDirectoryListing = async (
  directoryInfo: DirectoryInfo | { id: "root" },
  subDirectories: DirectoryInfo[],
  files: Omit<FileInfo, "mediaDate">[],
) => {
  const filesystem = getFilesystem();
  await filesystem.transaction("rw", filesystem.directory, filesystem.file, async () => {
    const children = { parentId: directoryInfo.id };
    const directoryIds = new Set(subDirectories.map(({ id }) => id));
    const fileIds = new Set(files.map(({ id }) => id));
    const [oldDirectoryIds, oldFileIds] = await Promise.all([
      filesystem.directory.where(children).primaryKeys(),
      filesystem.file.where(children).primaryKeys(),
    ]);
    await deleteDirectoryTrees(oldDirectoryIds.filter((id) => !directoryIds.has(id)));
    await filesystem.file.bulkDelete(oldFileIds.filter((id) => !fileIds.has(id)));

    await filesystem.directory.bulkPut(
      [...(directoryInfo.id !== "root" ? [directoryInfo] : []), ...subDirectories].map(
        toDirectoryRow,
      ),
    );
    await mergeRows(filesystem.file, files.map(toFileRow));
  });
};

export const deleteDirectoryInfo = async (id: Uuid) => {
  const filesystem = getFilesystem();
  await filesystem.transaction("rw", filesystem.directory, filesystem.file, async () => {
    await deleteDirectoryTrees([id]);
  });
};

export const getAllFileInfos = async () => {
  return await getFilesystem().file.toArray();
};

export const getRecentMediaFileInfos = async (limit: number) => {
  return await getFilesystem().file.orderBy("mediaDate").reverse().limit(limit).toArray();
};

export const getFileInfos = async (parentId: DirectoryId) => {
  return await getFilesystem().file.where({ parentId }).toArray();
};

export const getFileInfo = async (id: Uuid) => {
  return await getFilesystem().file.get(id);
};

export const bulkGetFileInfos = async (ids: Uuid[]) => {
  return await getFilesystem().file.bulkGet(ids);
};

export const storeFileInfos = async (
  files: Omit<FileInfo, "mediaDate">[],
  categories: CategoryInfo[] = [],
) => {
  const filesystem = getFilesystem();
  await filesystem.transaction("rw", filesystem.file, filesystem.category, async () => {
    await mergeRows(filesystem.file, files.map(toFileRow));
    await mergeRows(filesystem.category, categories.map(toCategoryRow));
  });
};

export const bulkDeleteFileInfos = async (ids: Uuid[]) => {
  await getFilesystem().file.bulkDelete(ids);
};

export const getAllCategoryInfos = async () => {
  return await getFilesystem().category.toArray();
};

// Categories missing from the list have been deleted
export const storeAllCategoryInfos = async (categories: CategoryInfo[]) => {
  const filesystem = getFilesystem();
  await filesystem.transaction(
    "rw",
    filesystem.category,
    filesystem.categoryPreference,
    async () => {
      const ids = new Set(categories.map(({ id }) => id));
      const oldIds = await filesystem.category.toCollection().primaryKeys();
      const deletedIds = oldIds.filter((id) => !ids.has(id));
      await filesystem.category.bulkDelete(deletedIds);
      await filesystem.categoryPreference.bulkDelete(deletedIds);
      await mergeRows(filesystem.category, categories.map(toCategoryRow));
    },
  );
};

export const getCategoryInfos = async (parentId: CategoryId) => {
  return await getFilesystem().category.where({ parentId }).toArray();
};

export const getCategoryInfo = async (id: Uuid) => {
  return await getFilesystem().category.get(id);
};

export const bulkGetCategoryInfos = async (ids: Uuid[]) => {
  return await getFilesystem().category.bulkGet(ids);
};

// Categories missing from the listing have been deleted
export const storeCategoryListing = async (
  categoryInfo: CategoryInfo | { id: "root" },
  subCategories: CategoryInfo[],
  files: Omit<FileInfo, "mediaDate">[],
) => {
  const filesystem = getFilesystem();
  await filesystem.transaction(
    "rw",
    filesystem.category,
    filesystem.categoryPreference,
    filesystem.file,
    async () => {
      const categoryIds = new Set(subCategories.map(({ id }) => id));
      const oldCategoryIds = await filesystem.category
        .where({ parentId: categoryInfo.id })
        .primaryKeys();
      await deleteCategoryTrees(oldCategoryIds.filter((id) => !categoryIds.has(id)));

      await mergeRows(
        filesystem.category,
        [...(categoryInfo.id !== "root" ? [categoryInfo] : []), ...subCategories].map(
          toCategoryRow,
        ),
      );
      await mergeRows(filesystem.file, files.map(toFileRow));
    },
  );
};

export const deleteCategoryInfo = async (id: Uuid) => {
  const filesystem = getFilesystem();
  await filesystem.transaction(
    "rw",
    filesystem.category,
    filesystem.categoryPreference,
    async () => {
      await deleteCategoryTrees([id]);
    },
  );
};

export const getCategoryPreference = async (id: Uuid) => {
  return await getFilesystem().categoryPreference.get(id);
};

export const storeCategoryPreference = async (preference: CategoryPreference) => {
  await getFilesystem().categoryPreference.put(preference);
};
