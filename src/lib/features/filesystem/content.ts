import {
  createUploadFileCache,
  deleteFileCache,
  deleteFileThumbnailCache,
  storeFileThumbnailCache,
} from "#lib/client/cache/index.ts";
import { prepareFileDecryption, saveDecryptedFile } from "#lib/client/service-worker.ts";
import { getAllFileInfos } from "#lib/client/storage/indexed-db/index.ts";
import { uploadBlob } from "#lib/client/transfer/chunked-upload.ts";
import { getChunkCount } from "#lib/shared/format/index.ts";
import { trpc } from "#trpc/client.ts";
import type { DataKey } from "./types.ts";

export interface StreamableFile {
  id: number;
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
    { isLegacy: !!isLegacy, dataKey: dataKey.key, contentType },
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
      { isLegacy: false, dataKey: dataKey.key, contentType: rendition.contentType },
    ))
  );
};

export const saveFile = async (file: StreamableFile & { name: string }) => {
  await getFileStreamUrl(file);
  saveDecryptedFile(file.id, file.name);
};

export const uploadFileThumbnail = async (fileId: number, thumbnail: Blob, dataKey: DataKey) => {
  const { uploadId } = await trpc.upload.startFileThumbnailUpload.mutate({
    file: fileId,
    dekVersion: dataKey.version,
  });
  await uploadBlob(uploadId, thumbnail, dataKey.key);
  await trpc.upload.completeFileThumbnailUpload.mutate({ uploadId });

  await storeFileThumbnailCache(fileId, await thumbnail.arrayBuffer());
};

export const uploadVideoRendition = async (
  fileId: number,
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

  const cache = createUploadFileCache(rendition.size);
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

// Files may be deleted on other devices
export const cleanupDeletedFileCaches = async () => {
  const liveFiles = new Set(await trpc.file.list.query());
  const maybeCachedFiles = await getAllFileInfos();

  await Promise.all(
    maybeCachedFiles
      .filter(({ id }) => !liveFiles.has(id))
      .flatMap(({ id }) => [deleteFileCache(id), deleteFileThumbnailCache(id)]),
  );
};
