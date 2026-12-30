import { trpc } from "#trpc/client.ts";
import { uploadBlob } from "./chunked-upload.ts";

export const uploadThumbnail = async (
  fileId: Uuid,
  thumbnail: Blob,
  dataKey: CryptoKey,
  dataKeyVersion: Date,
) => {
  const { uploadId } = await trpc.upload.startFileThumbnailUpload.mutate({
    file: fileId,
    dekVersion: dataKeyVersion,
  });
  await uploadBlob(uploadId, thumbnail, dataKey);
  return await trpc.upload.completeFileThumbnailUpload.mutate({ uploadId });
};
