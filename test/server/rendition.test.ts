import { createHash } from "crypto";
import { access } from "fs/promises";
import { Readable } from "stream";
import { beforeEach, describe, expect, it } from "vitest";
import { UploadRepo, db } from "#lib/server/db/index.ts";
import { processPendingFileDeletions } from "#lib/server/services/file-deletion.ts";
import { DirectoryService, FileService, UploadService } from "#lib/server/services/index.ts";
import {
  createDirectory,
  createFile,
  createUser,
  getQueuedDeletions,
  resetDatabase,
} from "../helpers/database.ts";
import { createStoredFile } from "../helpers/storage.ts";

const chunk = Buffer.alloc(100, 1);
const hash = createHash("sha256").update(chunk).digest("base64");

const codecs = { videoCodec: "hvc1.1.6.L93.B0", audioCodec: "mp4a.40.2" };

const startUpload = async (userId: Uuid, fileId: Uuid) => {
  const { dekVersion } = await FileService.getFile(userId, fileId);
  const { uploadId } = await UploadService.startVideoRenditionUpload({
    userId,
    fileId,
    dekVersion,
    totalChunks: 1,
    contentType: "video/mp4",
  });
  const { path } = (await UploadRepo.getUploadSession(db, uploadId, userId))!;
  await UploadService.uploadChunk(userId, uploadId, 1, Readable.from([chunk]));
  return { uploadId, path };
};

const createFileWithRendition = async (userId: Uuid, parentId: DirectoryId = "root") => {
  const path = await createStoredFile();
  const fileId = await createFile(userId, parentId, path);
  const { uploadId, path: renditionPath } = await startUpload(userId, fileId);
  await UploadService.completeVideoRenditionUpload(userId, uploadId, hash, codecs);
  return { fileId, path, renditionPath };
};

beforeEach(resetDatabase);

describe("video rendition", () => {
  it("is registered without affecting the original file", async () => {
    const { userId } = await createUser();
    const { fileId } = await createFileWithRendition(userId);

    expect(await FileService.getVideoRendition(userId, fileId)).toMatchObject({
      contentType: "video/mp4",
      encContentHash: hash,
      ...codecs,
    });
    expect(await FileService.getAllFileIds(userId)).toEqual([fileId]);
    expect((await FileService.getFile(userId, fileId)).contentType).toBe("image/png");

    const { encContentStream, range } = await FileService.getVideoRenditionStream(userId, fileId);
    await encContentStream.cancel();
    expect(range.total).toBe(chunk.length);
  });

  it("may have no audio", async () => {
    const { userId } = await createUser();
    const fileId = await createFile(userId, "root", await createStoredFile());
    const { uploadId } = await startUpload(userId, fileId);

    await UploadService.completeVideoRenditionUpload(userId, uploadId, hash, {
      videoCodec: "avc1.640028",
      audioCodec: null,
    });

    expect(await FileService.getVideoRendition(userId, fileId)).toMatchObject({
      videoCodec: "avc1.640028",
      audioCodec: null,
    });
  });

  it("returns null for files without a rendition", async () => {
    const { userId } = await createUser();
    const fileId = await createFile(userId, "root", await createStoredFile());

    expect(await FileService.getVideoRendition(userId, fileId)).toBeNull();
    await expect(FileService.getVideoRenditionStream(userId, fileId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("rejects access to another user's file", async () => {
    const { userId: ownerId } = await createUser();
    const { userId: otherId } = await createUser();
    const { fileId } = await createFileWithRendition(ownerId);
    const { dekVersion } = await FileService.getFile(ownerId, fileId);

    await expect(FileService.getVideoRendition(otherId, fileId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(FileService.getVideoRenditionStream(otherId, fileId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      UploadService.startVideoRenditionUpload({
        userId: otherId,
        fileId,
        dekVersion,
        totalChunks: 1,
        contentType: "video/mp4",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects replacing an existing rendition", async () => {
    const { userId } = await createUser();
    const { fileId } = await createFileWithRendition(userId);

    await expect(startUpload(userId, fileId)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("keeps only one rendition when uploaded concurrently", async () => {
    const { userId } = await createUser();
    const fileId = await createFile(userId, "root", await createStoredFile());
    const uploads = [await startUpload(userId, fileId), await startUpload(userId, fileId)];

    const results = await Promise.allSettled(
      uploads.map(({ uploadId }) =>
        UploadService.completeVideoRenditionUpload(userId, uploadId, hash, codecs),
      ),
    );

    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    const rejectedIndex = results.findIndex(({ status }) => status === "rejected");
    expect(results[rejectedIndex]).toMatchObject({ reason: { code: "CONFLICT" } });

    await processPendingFileDeletions();
    await expect(access(uploads[rejectedIndex]!.path)).rejects.toThrow();
    await expect(access(uploads[1 - rejectedIndex]!.path)).resolves.toBeUndefined();
  });

  it("discards corrupted uploads", async () => {
    const { userId } = await createUser();
    const fileId = await createFile(userId, "root", await createStoredFile());
    const { uploadId } = await startUpload(userId, fileId);

    await expect(
      UploadService.completeVideoRenditionUpload(userId, uploadId, "invalid", codecs),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await UploadRepo.getUploadSession(db, uploadId, userId)).toBeNull();
    expect(await FileService.getVideoRendition(userId, fileId)).toBeNull();
  });

  it("is deleted with the file", async () => {
    const { userId } = await createUser();
    const { fileId, path, renditionPath } = await createFileWithRendition(userId);

    await FileService.deleteFiles(userId, [fileId]);
    await processPendingFileDeletions();

    for (const deletedPath of [path, renditionPath]) {
      await expect(access(deletedPath)).rejects.toThrow();
    }
    expect(await getQueuedDeletions()).toEqual([]);
  });

  it("is deleted with the parent directory", async () => {
    const { userId } = await createUser();
    const directoryId = await createDirectory(userId);
    const { path, renditionPath } = await createFileWithRendition(userId, directoryId);

    await DirectoryService.deleteDirectories(userId, [directoryId]);
    await processPendingFileDeletions();

    for (const deletedPath of [path, renditionPath]) {
      await expect(access(deletedPath)).rejects.toThrow();
    }
  });
});
