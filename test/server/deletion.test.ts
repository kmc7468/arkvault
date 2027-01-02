import { access } from "fs/promises";
import { sql } from "kysely";
import { beforeEach, describe, expect, it } from "vitest";
import { UploadRepo, db } from "#lib/server/db/index.ts";
import { processPendingFileDeletions } from "#lib/server/services/file-deletion.ts";
import { DirectoryService, FileService } from "#lib/server/services/index.ts";
import {
  ciphertext,
  createDirectory,
  createFile,
  createUser,
  getQueuedDeletions,
  newEntryParams,
  resetDatabase,
} from "../helpers/database.ts";
import { createStoredFile } from "../helpers/storage.ts";

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

beforeEach(resetDatabase);

describe("file deletion", () => {
  it("deletes the stored file after the database row is deleted", async () => {
    const { userId } = await createUser();
    const path = await createStoredFile();
    const fileId = await createFile(userId, "root", path);

    await FileService.deleteFiles(userId, [fileId]);
    await processPendingFileDeletions();

    expect(await exists(path)).toBe(false);
    expect(await getQueuedDeletions()).toEqual([]);
  });

  it("keeps failed deletions in the queue", async () => {
    const { userId } = await createUser();
    const fileId = await createFile(userId, "root", "/proc/version"); // Can't be deleted

    await FileService.deleteFiles(userId, [fileId]);
    await processPendingFileDeletions();

    expect(await getQueuedDeletions()).toEqual(["/proc/version"]);
  });

  it("deletes directories recursively including pending uploads", async () => {
    const { userId } = await createUser();
    const rootId = await createDirectory(userId);
    const childId = await createDirectory(userId, rootId);
    const grandchildId = await createDirectory(userId, childId);
    const otherId = await createDirectory(userId);

    const paths = await Promise.all([1, 2, 3, 4].map(() => createStoredFile()));
    const fileIds = [
      await createFile(userId, rootId, paths[0]!),
      await createFile(userId, grandchildId, paths[1]!),
    ];
    const otherFileId = await createFile(userId, otherId, paths[2]!);
    await UploadRepo.createFileUploadSession(db, {
      ...newEntryParams(userId, childId),
      id: crypto.randomUUID(),
      path: paths[3]!,
      totalChunks: 1,
      expiresAt: new Date(Date.now() + 60_000),
      hskVersion: null,
      contentType: "image/png",
      encCreatedAt: null,
      encLastModifiedAt: ciphertext(),
    });

    const { deletedFileIds } = await DirectoryService.deleteDirectories(userId, [rootId]);

    expect(deletedFileIds.sort()).toEqual(fileIds.sort());
    expect(await getQueuedDeletions()).toEqual([paths[0], paths[1], paths[3]].sort());
    await expect(DirectoryService.getDirectory(userId, grandchildId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect((await FileService.getFile(userId, otherFileId)).id).toBe(otherFileId);
  });

  it("deletes directories with more files than the parameter limit of PostgreSQL", async () => {
    const fileCount = 65_536;
    const { userId } = await createUser();
    const directoryId = await createDirectory(userId);
    await createFile(userId, directoryId, "/nonexistent/1");
    await sql`
      INSERT INTO file (
        parent_id, user_id, path, master_encryption_key_version, encrypted_data_encryption_key,
        data_encryption_key_version, content_type, encrypted_content_hash, encrypted_name,
        encrypted_last_modified_at
      )
      SELECT
        parent_id, user_id, '/nonexistent/' || i, master_encryption_key_version, 'bulk' || i,
        data_encryption_key_version, content_type, encrypted_content_hash, encrypted_name,
        encrypted_last_modified_at
      FROM file, generate_series(2, ${fileCount}::integer) i
    `.execute(db);

    const { deletedFileIds } = await DirectoryService.deleteDirectories(userId, [directoryId]);

    expect(deletedFileIds).toHaveLength(fileCount);
    expect(await FileService.getAllFileIds(userId)).toEqual([]);
  });

  it("deletes several files and directories, and ignores those already deleted", async () => {
    const { userId } = await createUser();
    const rootIds = [await createDirectory(userId), await createDirectory(userId)];
    const childId = await createDirectory(userId, rootIds[0]);
    const nestedFileId = await createFile(userId, childId, "/nonexistent/1");
    const fileIds = [
      await createFile(userId, "root", "/nonexistent/2"),
      await createFile(userId, "root", "/nonexistent/3"),
    ];
    const otherFileId = await createFile(userId, "root", "/nonexistent/4");

    // The child is also in one of the others
    const { deletedFileIds } = await DirectoryService.deleteDirectories(userId, [
      ...rootIds,
      childId,
    ]);
    expect(deletedFileIds).toEqual([nestedFileId]);
    await DirectoryService.deleteDirectories(userId, rootIds);
    await FileService.deleteFiles(userId, [nestedFileId, ...fileIds]);

    expect(await FileService.getAllFileIds(userId)).toEqual([otherFileId]);
    expect((await DirectoryService.getDirectory(userId, "root")).subDirectories).toEqual([]);
  });

  it("doesn't delete files and directories of another user", async () => {
    const { userId: ownerId } = await createUser();
    const { userId: otherId } = await createUser();
    const directoryId = await createDirectory(ownerId);
    const fileId = await createFile(ownerId, directoryId, "/nonexistent/1");

    await DirectoryService.deleteDirectories(otherId, [directoryId]);
    await FileService.deleteFiles(otherId, [fileId]);

    const { files } = await DirectoryService.getDirectory(ownerId, directoryId);
    expect(files.map(({ id }) => id)).toEqual([fileId]);
    expect(await getQueuedDeletions()).toEqual([]);
  });
});
