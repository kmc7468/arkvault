import { Dexie, type EntityTable } from "dexie";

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
  categoryIds?: Uuid[];
  isFavorite: boolean;
}

interface CategoryInfo {
  id: Uuid;
  parentId: CategoryId;
  name: string;
  files?: { id: Uuid; isRecursive: boolean }[];
  isFileRecursive?: boolean;
}

const filesystem = new Dexie("filesystem") as Dexie & {
  directory: EntityTable<DirectoryInfo, "id">;
  file: EntityTable<FileInfo, "id">;
  category: EntityTable<CategoryInfo, "id">;
};

filesystem
  .version(3)
  .stores({
    directory: "id, parentId",
    file: "id, parentId",
    category: "id, parentId",
  })
  .upgrade(async (trx) => {
    await trx
      .table("category")
      .toCollection()
      .modify((category) => {
        category.isFileRecursive = false;
      });
  });

filesystem.version(4).upgrade(async (trx) => {
  await Promise.all([
    trx
      .table("directory")
      .toCollection()
      .modify((directory) => {
        directory.isFavorite = false;
      }),
    trx
      .table("file")
      .toCollection()
      .modify((file) => {
        file.isFavorite = false;
      }),
  ]);
});

// IDs were integers before version 5
filesystem.version(5).upgrade(async (trx) => {
  await Promise.all([
    trx.table("directory").clear(),
    trx.table("file").clear(),
    trx.table("category").clear(),
  ]);
});

export const getDirectoryInfos = async (parentId: DirectoryId) => {
  return await filesystem.directory.where({ parentId }).toArray();
};

export const getDirectoryInfo = async (id: Uuid) => {
  return await filesystem.directory.get(id);
};

export const storeDirectoryInfo = async (directoryInfo: DirectoryInfo) => {
  await filesystem.directory.upsert(directoryInfo.id, {
    parentId: directoryInfo.parentId,
    name: directoryInfo.name,
    isFavorite: directoryInfo.isFavorite,
  });
};

export const deleteDirectoryInfo = async (id: Uuid) => {
  await filesystem.directory.delete(id);
};

export const deleteDanglingDirectoryInfos = async (parentId: DirectoryId, validIds: Set<Uuid>) => {
  await filesystem.directory
    .where({ parentId })
    .and((directory) => !validIds.has(directory.id))
    .delete();
};

export const getAllFileInfos = async () => {
  return await filesystem.file.toArray();
};

export const getFileInfos = async (parentId: DirectoryId) => {
  return await filesystem.file.where({ parentId }).toArray();
};

export const getFileInfo = async (id: Uuid) => {
  return await filesystem.file.get(id);
};

export const bulkGetFileInfos = async (ids: Uuid[]) => {
  return await filesystem.file.bulkGet(ids);
};

export const storeFileInfo = async (fileInfo: FileInfo) => {
  await filesystem.file.upsert(fileInfo.id, {
    parentId: fileInfo.parentId,
    name: fileInfo.name,
    contentType: fileInfo.contentType,
    createdAt: fileInfo.createdAt,
    lastModifiedAt: fileInfo.lastModifiedAt,
    categoryIds: fileInfo.categoryIds,
    isFavorite: fileInfo.isFavorite,
  });
};

export const deleteFileInfo = async (id: Uuid) => {
  await filesystem.file.delete(id);
};

export const bulkDeleteFileInfos = async (ids: Uuid[]) => {
  await filesystem.file.bulkDelete(ids);
};

export const deleteDanglingFileInfos = async (parentId: DirectoryId, validIds: Set<Uuid>) => {
  await filesystem.file
    .where({ parentId })
    .and((file) => !validIds.has(file.id))
    .delete();
};

export const getCategoryInfos = async (parentId: CategoryId) => {
  return await filesystem.category.where({ parentId }).toArray();
};

export const getCategoryInfo = async (id: Uuid) => {
  return await filesystem.category.get(id);
};

export const bulkGetCategoryInfos = async (ids: Uuid[]) => {
  return await filesystem.category.bulkGet(ids);
};

export const storeCategoryInfo = async (categoryInfo: CategoryInfo) => {
  await filesystem.category.upsert(categoryInfo.id, {
    parentId: categoryInfo.parentId,
    name: categoryInfo.name,
    files: categoryInfo.files,
    isFileRecursive: categoryInfo.isFileRecursive,
  });
};

export const updateCategoryInfo = async (id: Uuid, changes: { isFileRecursive?: boolean }) => {
  await filesystem.category.update(id, changes);
};

export const deleteCategoryInfo = async (id: Uuid) => {
  await filesystem.category.delete(id);
};

export const deleteDanglingCategoryInfos = async (parentId: CategoryId, validIds: Set<Uuid>) => {
  await filesystem.category
    .where({ parentId })
    .and((category) => !validIds.has(category.id))
    .delete();
};

export const cleanupDanglingInfos = async () => {
  const validDirectoryIds: Uuid[] = [];
  const validFileIds: Uuid[] = [];
  const directoryQueue: DirectoryId[] = ["root"];

  while (true) {
    const directoryId = directoryQueue.shift();
    if (!directoryId) break;

    const [subDirectories, files] = await Promise.all([
      filesystem.directory.where({ parentId: directoryId }).toArray(),
      filesystem.file.where({ parentId: directoryId }).toArray(),
    ]);
    subDirectories.forEach(({ id }) => {
      validDirectoryIds.push(id);
      directoryQueue.push(id);
    });
    files.forEach(({ id }) => validFileIds.push(id));
  }

  const validCategoryIds: Uuid[] = [];
  const categoryQueue: CategoryId[] = ["root"];

  while (true) {
    const categoryId = categoryQueue.shift();
    if (!categoryId) break;

    const subCategories = await filesystem.category.where({ parentId: categoryId }).toArray();
    subCategories.forEach(({ id }) => {
      validCategoryIds.push(id);
      categoryQueue.push(id);
    });
  }

  await Promise.all([
    filesystem.directory.where("id").noneOf(validDirectoryIds).delete(),
    filesystem.file.where("id").noneOf(validFileIds).delete(),
    filesystem.category.where("id").noneOf(validCategoryIds).delete(),
  ]);
};
