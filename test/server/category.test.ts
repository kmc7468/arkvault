import { beforeEach, describe, expect, it } from "vitest";
import { db } from "#lib/server/db/index.ts";
import { CategoryService, FileService } from "#lib/server/services/index.ts";
import { createCategory, createFile, createUser, resetDatabase } from "../helpers/database.ts";

beforeEach(resetDatabase);

const getCategoryIds = async (userId: Uuid, fileId: Uuid) => {
  const { categories } = await FileService.getFile(userId, fileId);
  return categories.map(({ id }) => id).sort();
};

const getLogs = async () => {
  return await db
    .selectFrom("file_log")
    .select(["file_id", "category_id", "action"])
    .orderBy("id")
    .execute();
};

const setUp = async () => {
  const { userId } = await createUser();
  const fileIds = [
    await createFile(userId, "root", `/${userId}/1`),
    await createFile(userId, "root", `/${userId}/2`),
  ] as const;
  const categoryIds = [await createCategory(userId), await createCategory(userId)] as const;
  return { userId, fileIds, categoryIds };
};

describe("categories of files", () => {
  it("adds and removes several files at once, and ignores those already changed", async () => {
    const { userId, fileIds, categoryIds } = await setUp();
    await CategoryService.updateFileCategories(userId, [fileIds[0]], {
      addedCategoryIds: [categoryIds[0]],
      removedCategoryIds: [],
    });
    await CategoryService.updateFileCategories(userId, [...fileIds], {
      addedCategoryIds: [...categoryIds],
      removedCategoryIds: [],
    });

    for (const fileId of fileIds) {
      expect(await getCategoryIds(userId, fileId)).toEqual([...categoryIds].sort());
    }
    expect(await getLogs()).toHaveLength(4);

    await CategoryService.updateFileCategories(userId, [...fileIds], {
      addedCategoryIds: [categoryIds[1]],
      removedCategoryIds: [categoryIds[0]],
    });
    for (const fileId of fileIds) {
      expect(await getCategoryIds(userId, fileId)).toEqual([categoryIds[1]]);
    }
    expect((await getLogs()).slice(4).sort((a, b) => a.file_id.localeCompare(b.file_id))).toEqual(
      [...fileIds].sort().map((fileId) => ({
        file_id: fileId,
        category_id: categoryIds[0],
        action: "remove-from-category",
      })),
    );
  });

  it("rejects changing categories or files of another user", async () => {
    const { userId, fileIds, categoryIds } = await setUp();
    const other = await setUp();

    for (const key of ["addedCategoryIds", "removedCategoryIds"] as const) {
      const changes = { addedCategoryIds: [], removedCategoryIds: [] };
      await expect(
        CategoryService.updateFileCategories(userId, [...fileIds], {
          ...changes,
          [key]: [categoryIds[0], other.categoryIds[0]],
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Category not found" });
      await expect(
        CategoryService.updateFileCategories(userId, [fileIds[0], other.fileIds[0]], {
          ...changes,
          [key]: [categoryIds[0]],
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND", message: "File not found" });
    }
    expect(await getLogs()).toEqual([]);
  });

  it("lists only the categories of the user", async () => {
    const { userId } = await createUser();
    const { userId: otherId } = await createUser();
    const parentId = await createCategory(userId);
    const childId = await createCategory(userId, parentId);
    await createCategory(otherId);

    const categories = await CategoryService.getAllCategories(userId);
    expect(categories.map(({ id }) => id).sort()).toEqual([parentId, childId].sort());
  });
});
