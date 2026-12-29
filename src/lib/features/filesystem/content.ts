import {
  createUploadFileCache,
  deleteFileCache,
  deleteFileThumbnailCache,
  storeFileThumbnailCache,
} from "#lib/client/cache/index.ts";
import { prepareFileDecryption, saveDecryptedFile } from "#lib/client/service-worker.ts";
import { getAllFileInfos } from "#lib/client/storage/indexed-db/index.ts";
import { uploadBlob } from "#lib/client/transfer/chunked-upload.ts";
import { uploadThumbnail } from "#lib/client/transfer/thumbnail-upload.ts";
import { getChunkCount } from "#lib/shared/format/index.ts";
import { showToast } from "#lib/ui/index.ts";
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

// The file must be prepared by `getFileStreamUrl`
export const saveFile = ({ id, name }: { id: number; name: string }) => {
  saveDecryptedFile(id, name, () => showToast("파일을 다운로드하지 못했어요."));
};

export const uploadFileThumbnail = async (fileId: number, thumbnail: Blob, dataKey: DataKey) => {
  await uploadThumbnail(fileId, thumbnail, dataKey.key, dataKey.version);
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
