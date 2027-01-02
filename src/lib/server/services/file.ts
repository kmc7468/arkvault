import {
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
import { createEncContentStream } from "#lib/server/storage/index.ts";
import type { RangeRequest } from "#lib/shared/http.ts";
import { dekVersionMismatchOrNotFoundError } from "./common.ts";
import { schedulePendingFileDeletions } from "./file-deletion.ts";

const fileNotFoundError = () => new AppError("NOT_FOUND", "File not found");

export const getFile = async (userId: Uuid, fileId: Uuid) => {
  const file = await FileRepo.getFile(db, userId, fileId);
  if (!file) {
    throw fileNotFoundError();
  }

  const categories = await FileRepo.getAllFileCategories(db, fileId);
  return { ...file, categories };
};

export const getFiles = async (userId: Uuid, fileIds: Uuid[]) => {
  return await FileRepo.getFilesWithCategories(db, userId, fileIds);
};

export const getAllFileIds = async (userId: Uuid) => {
  return await FileRepo.getAllFileIds(db, userId);
};

export const getFileIdsByContentHmac = async (
  userId: Uuid,
  hskVersion: number,
  contentHmac: string,
) => {
  return await FileRepo.getAllFileIdsByContentHmac(db, userId, hskVersion, contentHmac);
};

export const getFilesWithoutThumbnail = async (userId: Uuid) => {
  return await FileRepo.getFilesWithoutThumbnail(db, userId);
};

export const renameFile = async (
  userId: Uuid,
  fileId: Uuid,
  dekVersion: Date,
  encName: Ciphertext,
) => {
  await transaction(async (trx) => {
    if (!(await FileRepo.setFileEncName(trx, userId, fileId, dekVersion, encName))) {
      throw await dekVersionMismatchOrNotFoundError(
        FileRepo.getFile(trx, userId, fileId),
        "File not found",
      );
    }

    await LogRepo.appendFileLog(trx, { file_id: fileId, action: "rename", new_name: encName });
  });
};

// Ignores files which don't exist, as they may have been deleted on another device
export const deleteFiles = async (userId: Uuid, fileIds: Uuid[]) => {
  await transaction(async (trx) => {
    const files = await FileRepo.lockFilesForDeletion(trx, userId, fileIds);
    const lockedFileIds = files.map(({ id }) => id);

    const renditionPaths = await MediaRepo.getVideoRenditionPaths(trx, lockedFileIds);
    const uploadPaths = await UploadRepo.deleteUploadSessionsOf(trx, { fileIds: lockedFileIds });
    await FileRepo.deleteFiles(trx, lockedFileIds);
    await FileDeletionRepo.enqueueFileDeletions(trx, [
      ...files.flatMap(({ path, thumbnailPath }) => [path, thumbnailPath]),
      ...renditionPaths,
      ...uploadPaths,
    ]);
  });

  schedulePendingFileDeletions();
};

export const getFavoriteFiles = async (userId: Uuid) => {
  return await FileRepo.getAllFavoriteFiles(db, userId);
};

export const setFilesFavorite = async (userId: Uuid, fileIds: Uuid[], isFavorite: boolean) => {
  await transaction(async (trx) => {
    const changedFileIds = await FileRepo.setFilesFavorite(trx, userId, fileIds, isFavorite);
    if ((await FileRepo.lockFiles(trx, userId, fileIds)).length !== new Set(fileIds).size) {
      throw fileNotFoundError();
    }

    await LogRepo.appendFileFavoriteLogs(
      trx,
      isFavorite ? "add-to-favorites" : "remove-from-favorites",
      changedFileIds,
    );
  });
};

export const getFileThumbnail = async (userId: Uuid, fileId: Uuid) => {
  const thumbnail = await MediaRepo.getFileThumbnail(db, userId, fileId);
  if (!thumbnail) {
    throw new AppError("NOT_FOUND", "File or its thumbnail not found");
  }
  return thumbnail;
};

export const getVideoRendition = async (userId: Uuid, fileId: Uuid) => {
  const rendition = await MediaRepo.getVideoRendition(db, userId, fileId);
  if (!rendition && !(await FileRepo.getFile(db, userId, fileId))) {
    throw fileNotFoundError();
  }
  return rendition;
};

const decodeIv = (iv: string | null) => (iv ? Buffer.from(iv, "base64") : undefined);

export const getFileStream = async (userId: Uuid, fileId: Uuid, range?: RangeRequest) => {
  const file = await FileRepo.getFile(db, userId, fileId);
  if (!file) {
    throw fileNotFoundError();
  }
  return await createEncContentStream(file.path, decodeIv(file.encContentIv), range);
};

export const getFileThumbnailStream = async (userId: Uuid, fileId: Uuid, range?: RangeRequest) => {
  const thumbnail = await getFileThumbnail(userId, fileId);
  return {
    ...(await createEncContentStream(thumbnail.path, decodeIv(thumbnail.encContentIv), range)),
    updatedAt: thumbnail.updatedAt,
  };
};

export const getVideoRenditionStream = async (userId: Uuid, fileId: Uuid, range?: RangeRequest) => {
  const rendition = await getVideoRendition(userId, fileId);
  if (!rendition) {
    throw new AppError("NOT_FOUND", "Rendition not found");
  }
  return await createEncContentStream(rendition.path, undefined, range);
};
