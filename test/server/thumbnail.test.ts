import { Readable } from "stream";
import { beforeEach, describe, expect, it } from "vitest";
import { FileService, UploadService } from "#lib/server/services/index.ts";
import { createFile, createUser, resetDatabase } from "../helpers/database.ts";
import { createStoredFile } from "../helpers/storage.ts";

const uploadThumbnail = async (userId: Uuid, fileId: Uuid) => {
  const { dekVersion } = await FileService.getFile(userId, fileId);
  const { uploadId } = await UploadService.startFileThumbnailUpload(userId, fileId, dekVersion);
  await UploadService.uploadChunk(userId, uploadId, 1, Readable.from([Buffer.alloc(100, 1)]));
  return await UploadService.completeFileThumbnailUpload(userId, uploadId);
};

beforeEach(resetDatabase);

describe("file thumbnail", () => {
  it("returns the same update time when uploaded and downloaded", async () => {
    const { userId } = await createUser();
    const fileId = await createFile(userId, "root", await createStoredFile());

    // Created, and then replaced
    for (let i = 0; i < 2; i++) {
      const { updatedAt } = await uploadThumbnail(userId, fileId);
      const downloaded = await FileService.getFileThumbnailStream(userId, fileId);
      await downloaded.encContentStream.cancel();
      expect(downloaded.updatedAt).toEqual(updatedAt);
    }
  });
});
