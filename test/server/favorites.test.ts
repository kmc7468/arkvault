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

    await DirectoryService.setDirectoryFavorite(userId, directoryId, true);
    for (const isFavorite of [true, false, true]) {
      await FileService.setFileFavorite(userId, fileId, isFavorite);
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
});
