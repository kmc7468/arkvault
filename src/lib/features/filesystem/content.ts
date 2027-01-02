import { getActiveUserId } from "#lib/client/active-user.ts";
import {
  createUploadFileCache,
  deleteFileCache,
  deleteFileThumbnailCache,
  getCachedThumbnailFileIds,
  getFileCacheIndex,
  storeFileThumbnailCache,
} from "#lib/client/cache/index.ts";
import { prepareFileDecryption, saveDecryptedFile } from "#lib/client/service-worker.ts";
import { waitForDownload } from "#lib/client/transfer/download.svelte.ts";
import { withWakeLock } from "#lib/client/wake-lock.ts";
import { uploadBlob } from "#lib/client/transfer/chunked-upload.ts";
import { uploadThumbnail } from "#lib/client/transfer/thumbnail-upload.ts";
import { getChunkCount } from "#lib/shared/format/index.ts";
import { showToast } from "#lib/ui/index.ts";
import { trpc } from "#trpc/client.ts";
import type { DataKey } from "./types.ts";

export interface StreamableFile {
  id: Uuid;
  isLegacy?: boolean;
  dataKey?: DataKey;
  contentType: string;
}

export const getFileStreamUrl = async ({ id, isLegacy, dataKey, contentType }: StreamableFile) => {
  if (!dataKey) {
    throw new Error("Data key not loaded");
  }

  return await prepareFileDecryption(
    { fileId: id, variant: "original" },
    { userId: getActiveUserId(), isLegacy: !!isLegacy, dataKey: dataKey.key, contentType },
  );
};

// Returns `null` if there is no rendition
export const getVideoRenditionStreamUrl = async ({ id, dataKey }: StreamableFile) => {
  if (!dataKey) {
    throw new Error("Data key not loaded");
  }

  const rendition = await trpc.file.rendition.query({ id });
  return (
    rendition &&
    (await prepareFileDecryption(
      { fileId: id, variant: "rendition" },
      {
        userId: getActiveUserId(),
        isLegacy: false,
        dataKey: dataKey.key,
        contentType: rendition.contentType,
      },
    ))
  );
};

// The file must be prepared by `getFileStreamUrl`
export const saveFile = ({ id, name }: { id: Uuid; name: string }) => {
  saveDecryptedFile(id, name, () => showToast("파일을 다운로드하지 못했어요."));
};

// One by one, as each of them is decrypted while it is downloaded
export const downloadFiles = async (files: (StreamableFile & { name: string })[]) => {
  if (files.length > 1) {
    showToast(`파일 ${files.length}개를 차례로 다운로드할게요.`);
  }

  await withWakeLock(async () => {
    for (const [i, file] of files.entries()) {
      await getFileStreamUrl(file);
      const finished = waitForDownload(file.id);
      saveFile(file);
      if (i < files.length - 1) {
        await finished;
      }
    }
  });
};

export const uploadFileThumbnail = async (fileId: Uuid, thumbnail: Blob, dataKey: DataKey) => {
  const { updatedAt } = await uploadThumbnail(fileId, thumbnail, dataKey.key, dataKey.version);
  await storeFileThumbnailCache(fileId, await thumbnail.arrayBuffer(), updatedAt);
};

export const uploadVideoRendition = async (
  fileId: Uuid,
  rendition: Blob,
  codecs: { videoCodec: string; audioCodec?: string },
  dataKey: DataKey,
  onProgress?: (progress: number) => void,
) => {
  const { uploadId } = await trpc.upload.startVideoRenditionUpload.mutate({
    file: fileId,
    dekVersion: dataKey.version,
    chunks: getChunkCount(rendition.size),
    contentType: "video/mp4",
  });

  const cache = createUploadFileCache(getActiveUserId(), rendition.size);
  try {
    const { encContentHash } = await uploadBlob(uploadId, rendition, dataKey.key, {
      onProgress: ({ progress }) => onProgress?.(progress),
      onPlaintextChunk: cache.writeChunk,
    });
    await trpc.upload.completeVideoRenditionUpload.mutate({ uploadId, encContentHash, ...codecs });
  } catch (e) {
    await cache.discard();
    throw e;
  }

  await cache.commit({ fileId, variant: "rendition" }).catch(console.error);
};

// The files are already deleted from the server, so failures shouldn't be reported to the user.
// Those left are deleted at the next login.
export const deleteLocalContents = async (fileIds: Uuid[]) => {
  await Promise.all(fileIds.flatMap((id) => [deleteFileCache(id), deleteFileThumbnailCache(id)]));
};

// Files may be deleted on other devices
export const cleanupDeletedFileCaches = async () => {
  const liveFileIds = new Set(await trpc.file.list.query());
  const cachedFileIds = new Set([
    ...(await getFileCacheIndex(getActiveUserId())).map(({ fileId }) => fileId),
    ...(await getCachedThumbnailFileIds()),
  ]);

  await deleteLocalContents([...cachedFileIds].filter((id) => !liveFileIds.has(id)));
};
