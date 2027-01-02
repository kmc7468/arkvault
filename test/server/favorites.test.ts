import { beforeEach, describe, expect, it } from "vitest";
import { db } from "#lib/server/db/index.ts";
import { DirectoryService, FileService } from "#lib/server/services/index.ts";
import { createDirectory, createFile, createUser, resetDatabase } from "../helpers/database.ts";

beforeEach(resetDatabase);

describe("favorites", () => {
  it("returns when they were added last", async () => {
    const { userId } = await createUser();
    const directoryId = await createDirectory(userId);
    const fileId = await createFile(userId, "root", "/file");

    await DirectoryService.setDirectoriesFavorite(userId, [directoryId], true);
    for (const isFavorite of [true, false, true]) {
      await FileService.setFilesFavorite(userId, [fileId], isFavorite);
    }

    const logs = await db
      .selectFrom("file_log")
      .select("timestamp")
      .where("action", "=", "add-to-favorites")
      .orderBy("id", "desc")
      .execute();
    expect(await FileService.getFavoriteFiles(userId)).toMatchObject([
      { id: fileId, favoritedAt: logs[0]!.timestamp },
    ]);
    expect(await DirectoryService.getFavoriteDirectories(userId)).toMatchObject([
      { id: directoryId, favoritedAt: expect.any(Date) },
    ]);
  });

  it("records only those changed", async () => {
    const { userId } = await createUser();
    const fileIds = [
      await createFile(userId, "root", "/file/1"),
      await createFile(userId, "root", "/file/2"),
    ];
    await FileService.setFilesFavorite(userId, [fileIds[0]!], true);
    await FileService.setFilesFavorite(userId, fileIds, true);

    const logs = await db.selectFrom("file_log").select("file_id").orderBy("id").execute();
    expect(logs.map(({ file_id }) => file_id)).toEqual(fileIds);
  });

  it("rejects files and directories of another user", async () => {
    const { userId: ownerId } = await createUser();
    const { userId } = await createUser();
    const fileId = await createFile(ownerId, "root", "/file/1");
    const ownFileId = await createFile(userId, "root", "/file/2");
    const directoryId = await createDirectory(ownerId);

    await expect(
      FileService.setFilesFavorite(userId, [ownFileId, fileId], true),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "File not found" });
    await expect(
      DirectoryService.setDirectoriesFavorite(userId, [directoryId], true),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Directory not found" });
    expect(await FileService.getFavoriteFiles(userId)).toEqual([]);
    expect(await FileService.getFavoriteFiles(ownerId)).toEqual([]);
  });
});
