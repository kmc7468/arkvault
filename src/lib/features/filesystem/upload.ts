import { storeFileThumbnailCache } from "#lib/client/cache/index.ts";
import { uploadFile as doUploadFile } from "#lib/client/transfer/index.ts";
import { invalidateDirectory } from "./directory.ts";

export const uploadFile = async (
  file: File,
  parentId: DirectoryId,
  onDuplicate: () => Promise<boolean>,
) => {
  const res = await doUploadFile(file, parentId, onDuplicate);
  if (!res) return false;

  invalidateDirectory(parentId);
  if (res.thumbnailBuffer) {
    void storeFileThumbnailCache(res.fileId, res.thumbnailBuffer);
  }
  return true;
};
