import { CategoryRepo, FileRepo, LogRepo, db, transaction } from "#lib/server/db/index.ts";
import type { Ciphertext } from "#lib/server/db/schema/index.ts";
import { AppError } from "#lib/server/errors.ts";
import {
  dekVersionMismatchOrNotFoundError,
  ensureActiveMekVersion,
  ensureFreshDekVersion,
} from "./common.ts";

const categoryNotFoundError = () => new AppError("NOT_FOUND", "Category not found");

export const getCategory = async (userId: Uuid, categoryId: CategoryId, recurse: boolean) => {
  const category =
    categoryId !== "root" ? await CategoryRepo.getCategory(db, userId, categoryId) : undefined;
  if (category === null) {
    throw categoryNotFoundError();
  }

  const [subCategories, files] = await Promise.all([
    CategoryRepo.getAllCategoriesByParent(db, userId, categoryId),
    categoryId !== "root"
      ? FileRepo.getAllFilesByCategory(db, userId, categoryId, recurse)
      : undefined,
  ]);
  return { category, subCategories, files };
};

export const getAllCategories = async (userId: Uuid) => {
  return await CategoryRepo.getAllCategories(db, userId);
};

export const createCategory = async (params: CategoryRepo.NewCategory) => {
  ensureFreshDekVersion(params.dekVersion);

  return await transaction(async (trx) => {
    await ensureActiveMekVersion(trx, params.userId, params.mekVersion);
    if (
      params.parentId !== "root" &&
      !(await CategoryRepo.lockCategory(trx, params.userId, params.parentId))
    ) {
      throw categoryNotFoundError();
    }

    const { id } = await CategoryRepo.createCategory(trx, params);
    await LogRepo.appendCategoryLog(trx, {
      category_id: id,
      action: "create",
      new_name: params.encName,
    });
    return { id };
  });
};

export const renameCategory = async (
  userId: Uuid,
  categoryId: Uuid,
  dekVersion: Date,
  encName: Ciphertext,
) => {
  await transaction(async (trx) => {
    if (!(await CategoryRepo.setCategoryEncName(trx, userId, categoryId, dekVersion, encName))) {
      throw await dekVersionMismatchOrNotFoundError(
        CategoryRepo.getCategory(trx, userId, categoryId),
        "Category not found",
      );
    }

    await LogRepo.appendCategoryLog(trx, {
      category_id: categoryId,
      action: "rename",
      new_name: encName,
    });
  });
};

export const deleteCategory = async (userId: Uuid, categoryId: Uuid) => {
  if (!(await CategoryRepo.deleteCategory(db, userId, categoryId))) {
    throw categoryNotFoundError();
  }
};

export const updateFileCategories = async (
  userId: Uuid,
  fileIds: Uuid[],
  changes: { addedCategoryIds: Uuid[]; removedCategoryIds: Uuid[] },
) => {
  const { addedCategoryIds, removedCategoryIds } = changes;
  const categoryIds = [...new Set([...addedCategoryIds, ...removedCategoryIds])];

  await transaction(async (trx) => {
    const lockedCategoryIds = await CategoryRepo.lockCategories(trx, userId, categoryIds);
    if (lockedCategoryIds.length !== categoryIds.length) {
      throw categoryNotFoundError();
    }
    const lockedFileIds = await FileRepo.lockFiles(trx, userId, fileIds);
    if (lockedFileIds.length !== new Set(fileIds).size) {
      throw new AppError("NOT_FOUND", "File not found");
    }

    const removed = await FileRepo.removeFilesFromCategories(trx, fileIds, removedCategoryIds);
    await LogRepo.appendFileCategoryLogs(trx, "remove-from-category", removed);
    const added = await FileRepo.addFilesToCategories(trx, fileIds, addedCategoryIds);
    await LogRepo.appendFileCategoryLogs(trx, "add-to-category", added);
  });
};
