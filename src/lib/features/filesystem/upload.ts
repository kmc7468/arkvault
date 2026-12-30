import { storeFileThumbnailCache } from "#lib/client/cache/index.ts";
import { uploadFile as doUploadFile } from "#lib/client/transfer/index.ts";
import { invalidateDirectory } from "./directory.ts";
import { requestRendition } from "./rendition.svelte.ts";

export const uploadFile = async (
  file: File,
  parentId: DirectoryId,
  onDuplicate: () => Promise<boolean>,
) => {
  const res = await doUploadFile(file, parentId, onDuplicate);
  if (!res) return false;

  invalidateDirectory(parentId);
  if (res.thumbnailBuffer && res.thumbnailUpdatedAt) {
    void storeFileThumbnailCache(res.fileId, res.thumbnailBuffer, res.thumbnailUpdatedAt);
  }
  if (res.contentType.startsWith("video/")) {
    void requestRendition(
      {
        id: res.fileId,
        contentType: res.contentType,
        dataKey: { key: res.dataKey, version: res.dataKeyVersion },
      },
      { source: file, isPlayable: !!res.thumbnailBuffer, isAutomatic: true },
    ).catch(console.error);
  }
  return true;
};
