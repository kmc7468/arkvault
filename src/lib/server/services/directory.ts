import {
  DirectoryRepo,
  FileDeletionRepo,
  FileRepo,
  LogRepo,
  MediaRepo,
  UploadRepo,
  db,
  transaction,
} from "#lib/server/db/index.ts";
import type { Ciphertext } from "#lib/server/db/schema/index.ts";
import { AppError } from "#lib/server/errors.ts";
import {
  dekVersionMismatchOrNotFoundError,
  ensureActiveMekVersion,
  ensureFreshDekVersion,
} from "./common.ts";
import { schedulePendingFileDeletions } from "./file-deletion.ts";

const directoryNotFoundError = () => new AppError("NOT_FOUND", "Directory not found");

export const getDirectory = async (userId: Uuid, directoryId: DirectoryId) => {
  const directory =
    directoryId !== "root" ? await DirectoryRepo.getDirectory(db, userId, directoryId) : undefined;
  if (directory === null) {
    throw directoryNotFoundError();
  }

  const [subDirectories, files] = await Promise.all([
    DirectoryRepo.getAllDirectoriesByParent(db, userId, directoryId),
    FileRepo.getAllFilesByParent(db, userId, directoryId),
  ]);
  return { directory, subDirectories, files };
};

export const createDirectory = async (params: DirectoryRepo.NewDirectory) => {
  ensureFreshDekVersion(params.dekVersion);

  await transaction(async (trx) => {
    await ensureActiveMekVersion(trx, params.userId, params.mekVersion);
    if (
      params.parentId !== "root" &&
      !(await DirectoryRepo.lockDirectory(trx, params.userId, params.parentId))
    ) {
      throw directoryNotFoundError();
    }

    const { id } = await DirectoryRepo.createDirectory(trx, params);
    await LogRepo.appendDirectoryLog(trx, {
      directory_id: id,
      action: "create",
      new_name: params.encName,
    });
  });
};

export const renameDirectory = async (
  userId: Uuid,
  directoryId: Uuid,
  dekVersion: Date,
  encName: Ciphertext,
) => {
  await transaction(async (trx) => {
    if (!(await DirectoryRepo.setDirectoryEncName(trx, userId, directoryId, dekVersion, encName))) {
      throw await dekVersionMismatchOrNotFoundError(
        DirectoryRepo.getDirectory(trx, userId, directoryId),
        "Directory not found",
      );
    }

    await LogRepo.appendDirectoryLog(trx, {
      directory_id: directoryId,
      action: "rename",
      new_name: encName,
    });
  });
};

// Ignores directories which don't exist, as they may have been deleted on another device
export const deleteDirectories = async (userId: Uuid, rootIds: Uuid[]) => {
  const deletedFileIds = await transaction(async (trx) => {
    const directoryIds = await DirectoryRepo.lockDirectoryTrees(trx, userId, rootIds);
    const files = await FileRepo.lockFilesInDirectoriesForDeletion(trx, directoryIds);
    const fileIds = files.map(({ id }) => id);
    const renditionPaths = await MediaRepo.getVideoRenditionPaths(trx, fileIds);
    const uploadPaths = await UploadRepo.deleteUploadSessionsOf(trx, { directoryIds, fileIds });
    await FileRepo.deleteFiles(trx, fileIds);
    await DirectoryRepo.deleteDirectories(trx, directoryIds);

    await FileDeletionRepo.enqueueFileDeletions(trx, [
      ...files.flatMap(({ path, thumbnailPath }) => [path, thumbnailPath]),
      ...renditionPaths,
      ...uploadPaths,
    ]);
    return fileIds;
  });

  schedulePendingFileDeletions();
  return { deletedFileIds };
};

export const getFavoriteDirectories = async (userId: Uuid) => {
  return await DirectoryRepo.getAllFavoriteDirectories(db, userId);
};

export const setDirectoriesFavorite = async (
  userId: Uuid,
  directoryIds: Uuid[],
  isFavorite: boolean,
) => {
  await transaction(async (trx) => {
    const changedDirectoryIds = await DirectoryRepo.setDirectoriesFavorite(
      trx,
      userId,
      directoryIds,
      isFavorite,
    );
    const lockedDirectoryIds = await DirectoryRepo.lockDirectories(trx, userId, directoryIds);
    if (lockedDirectoryIds.length !== new Set(directoryIds).size) {
      throw directoryNotFoundError();
    }

    await LogRepo.appendDirectoryFavoriteLogs(
      trx,
      isFavorite ? "add-to-favorites" : "remove-from-favorites",
      changedDirectoryIds,
    );
  });
};
