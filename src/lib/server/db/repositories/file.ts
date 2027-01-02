import { sql, type Selectable } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";
import type { Executor, Tx } from "../executor.ts";
import {
  decodeParentId,
  encodeParentId,
  parentIdOperator,
  withDirectoryTrees,
} from "../queries.ts";
import type { Ciphertext, FileTable } from "../schema/index.ts";
import { toCategory } from "./category.ts";

export interface File {
  id: Uuid;
  parentId: DirectoryId;
  userId: Uuid;
  path: string;
  mekVersion: number;
  encDek: string;
  dekVersion: Date;
  hskVersion: number | null;
  contentHmac: string | null;
  contentType: string;
  encContentIv: string | null;
  encContentHash: string;
  encName: Ciphertext;
  encCreatedAt: Ciphertext | null;
  encLastModifiedAt: Ciphertext;
  isFavorite: boolean;
}

export type NewFile = Omit<File, "id" | "isFavorite">;

const toFile = (row: Selectable<FileTable>): File => ({
  id: row.id,
  parentId: decodeParentId(row.parent_id),
  userId: row.user_id,
  path: row.path,
  mekVersion: row.master_encryption_key_version,
  encDek: row.encrypted_data_encryption_key,
  dekVersion: row.data_encryption_key_version,
  hskVersion: row.hmac_secret_key_version,
  contentHmac: row.content_hmac,
  contentType: row.content_type,
  encContentIv: row.encrypted_content_iv,
  encContentHash: row.encrypted_content_hash,
  encName: row.encrypted_name,
  encCreatedAt: row.encrypted_created_at,
  encLastModifiedAt: row.encrypted_last_modified_at,
  isFavorite: row.is_favorite,
});

export const createFile = async (executor: Executor, params: NewFile) => {
  const { id } = await executor
    .insertInto("file")
    .values({
      parent_id: encodeParentId(params.parentId),
      user_id: params.userId,
      path: params.path,
      master_encryption_key_version: params.mekVersion,
      encrypted_data_encryption_key: params.encDek,
      data_encryption_key_version: params.dekVersion,
      hmac_secret_key_version: params.hskVersion,
      content_hmac: params.contentHmac,
      content_type: params.contentType,
      encrypted_content_iv: params.encContentIv,
      encrypted_content_hash: params.encContentHash,
      encrypted_name: params.encName,
      encrypted_created_at: params.encCreatedAt,
      encrypted_last_modified_at: params.encLastModifiedAt,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id };
};

export const getFile = async (executor: Executor, userId: Uuid, fileId: Uuid) => {
  const file = await executor
    .selectFrom("file")
    .selectAll()
    .where("id", "=", fileId)
    .where("user_id", "=", userId)
    .limit(1)
    .executeTakeFirst();
  return file ? toFile(file) : null;
};

// Returns the IDs of those which exist
export const lockFiles = async (trx: Tx, userId: Uuid, fileIds: Uuid[]) => {
  const files = await trx
    .selectFrom("file")
    .select("id")
    .where("id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
    .where("user_id", "=", userId)
    .orderBy("id")
    .forShare()
    .execute();
  return files.map(({ id }) => id);
};

export const lockFileDekVersion = async (
  trx: Tx,
  userId: Uuid,
  fileId: Uuid,
  mode: "share" | "update" = "share",
) => {
  const query = trx
    .selectFrom("file")
    .select("data_encryption_key_version")
    .where("id", "=", fileId)
    .where("user_id", "=", userId)
    .limit(1);
  const file = await (mode === "update" ? query.forUpdate() : query.forShare()).executeTakeFirst();
  return file?.data_encryption_key_version ?? null;
};

const selectFilesForDeletion = (trx: Tx) =>
  trx
    .selectFrom("file")
    .leftJoin("thumbnail", "file.id", "thumbnail.file_id")
    .select(["file.id", "file.path", "thumbnail.path as thumbnailPath"])
    .forUpdate("file");

export const lockFilesForDeletion = async (trx: Tx, userId: Uuid, fileIds: Uuid[]) => {
  return await selectFilesForDeletion(trx)
    .where("file.id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
    .where("file.user_id", "=", userId)
    .orderBy("file.id")
    .execute();
};

export const lockFilesInDirectoriesForDeletion = async (trx: Tx, directoryIds: Uuid[]) => {
  if (directoryIds.length === 0) return [];
  return await selectFilesForDeletion(trx)
    .where("file.parent_id", "=", (eb) => eb.fn.any(eb.val(directoryIds)))
    .execute();
};

export const getAllFilesByParent = async (
  executor: Executor,
  userId: Uuid,
  parentId: DirectoryId,
) => {
  const files = await executor
    .selectFrom("file")
    .selectAll()
    .where("user_id", "=", userId)
    .where("parent_id", parentIdOperator(parentId), encodeParentId(parentId))
    .execute();
  return files.map(toFile);
};

export const getAllFilesByCategory = async (
  executor: Executor,
  userId: Uuid,
  categoryId: Uuid,
  recurse: boolean,
) => {
  const files = await executor
    .withRecursive("category_tree", (qc) =>
      qc
        .selectFrom("category")
        .select(["id", sql<number>`0`.as("depth")])
        .where("id", "=", categoryId)
        .where("user_id", "=", userId)
        .$if(recurse, (qb) =>
          qb.unionAll((qc) =>
            qc
              .selectFrom("category")
              .innerJoin("category_tree", "category.parent_id", "category_tree.id")
              .select(["category.id", sql<number>`depth + 1`.as("depth")]),
          ),
        ),
    )
    .selectFrom("category_tree")
    .innerJoin("file_category", "category_tree.id", "file_category.category_id")
    .innerJoin("file", "file_category.file_id", "file.id")
    .select(["file_id", "depth"])
    .selectAll("file")
    .distinctOn("file_id")
    .orderBy("file_id")
    .orderBy("depth")
    .execute();
  return files.map((file) => ({
    ...toFile(file),
    isRecursive: file.depth > 0,
  }));
};

export const getAllFileIds = async (executor: Executor, userId: Uuid) => {
  const files = await executor
    .selectFrom("file")
    .select("id")
    .where("user_id", "=", userId)
    .execute();
  return files.map(({ id }) => id);
};

export const getFilesWithoutThumbnail = async (executor: Executor, userId: Uuid, limit = 100) => {
  const files = await executor
    .selectFrom("file")
    .selectAll()
    .where("user_id", "=", userId)
    .where((eb) =>
      eb.or([eb("content_type", "like", "image/%"), eb("content_type", "like", "video/%")]),
    )
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("thumbnail")
            .select("thumbnail.id")
            .whereRef("thumbnail.file_id", "=", "file.id")
            .limit(1),
        ),
      ),
    )
    .limit(limit)
    .execute();
  return files.map(toFile);
};

export const getAllFileIdsByContentHmac = async (
  executor: Executor,
  userId: Uuid,
  hskVersion: number,
  contentHmac: string,
) => {
  const files = await executor
    .selectFrom("file")
    .select("id")
    .where("user_id", "=", userId)
    .where("hmac_secret_key_version", "=", hskVersion)
    .where("content_hmac", "=", contentHmac)
    .execute();
  return files.map(({ id }) => id);
};

export const getFilesWithCategories = async (executor: Executor, userId: Uuid, fileIds: Uuid[]) => {
  const files = await executor
    .selectFrom("file")
    .selectAll()
    .select((eb) =>
      jsonArrayFrom(
        eb
          .selectFrom("file_category")
          .innerJoin("category", "file_category.category_id", "category.id")
          .where("file_category.file_id", "=", eb.ref("file.id"))
          .selectAll("category"),
      ).as("categories"),
    )
    .where("id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
    .where("user_id", "=", userId)
    .execute();
  return files.map((file) => ({
    ...toFile(file),
    categories: file.categories.map(toCategory),
  }));
};

export const getAllFavoriteFiles = async (executor: Executor, userId: Uuid) => {
  const files = await executor
    .selectFrom("file")
    .leftJoin(
      (eb) =>
        eb
          .selectFrom("file_log")
          .select(["file_id", (eb) => eb.fn.max("timestamp").as("favorited_at")])
          .where("action", "=", "add-to-favorites")
          .groupBy("file_id")
          .as("log"),
      (join) => join.onRef("log.file_id", "=", "file.id"),
    )
    .selectAll("file")
    .select("favorited_at")
    .where("user_id", "=", userId)
    .where("is_favorite", "=", true)
    .execute();
  return files.map((file) => ({ ...toFile(file), favoritedAt: file.favorited_at }));
};

export const searchFiles = async (
  executor: Executor,
  userId: Uuid,
  filters: {
    ancestorId: DirectoryId;
    inFavorites: boolean;
    includeCategoryIds: Uuid[];
    excludeCategoryIds: Uuid[];
  },
) => {
  const baseQuery = withDirectoryTrees(executor, userId, {
    rootIds: filters.ancestorId !== "root" ? [filters.ancestorId] : [],
    inFavorites: filters.inFavorites,
  })
    .withRecursive("include_category_tree", (qc) =>
      qc
        .selectFrom("category")
        .select(["id", "id as root_id"])
        .where("id", "=", (eb) => eb.fn.any(eb.val(filters.includeCategoryIds)))
        .where("user_id", "=", userId)
        .unionAll((qc) =>
          qc
            .selectFrom("category as c")
            .innerJoin("include_category_tree as ct", "c.parent_id", "ct.id")
            .select(["c.id", "ct.root_id"]),
        ),
    )
    .withRecursive("exclude_category_tree", (qc) =>
      qc
        .selectFrom("category")
        .select("id")
        .where("id", "=", (eb) => eb.fn.any(eb.val(filters.excludeCategoryIds)))
        .where("user_id", "=", userId)
        .unionAll((qc) =>
          qc
            .selectFrom("category as c")
            .innerJoin("exclude_category_tree as ct", "c.parent_id", "ct.id")
            .select("c.id"),
        ),
    )
    .selectFrom("file")
    .selectAll("file")
    .where("user_id", "=", userId)
    .$if(filters.ancestorId !== "root", (qb) =>
      qb.where((eb) =>
        eb.exists(eb.selectFrom("directory_tree as dt").whereRef("dt.id", "=", "file.parent_id")),
      ),
    )
    .$if(filters.inFavorites, (qb) =>
      qb.where((eb) =>
        eb.or([
          eb("is_favorite", "=", true),
          eb.exists(
            eb.selectFrom("favorite_directory_tree as dt").whereRef("dt.id", "=", "file.parent_id"),
          ),
        ]),
      ),
    )
    .$if(filters.excludeCategoryIds.length > 0, (qb) =>
      qb.where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom("file_category")
              .innerJoin("exclude_category_tree", "category_id", "exclude_category_tree.id")
              .whereRef("file_id", "=", "file.id"),
          ),
        ),
      ),
    );
  // Must belong to all the included categories
  const files =
    filters.includeCategoryIds.length > 0
      ? await baseQuery
          .innerJoin("file_category", "file.id", "file_category.file_id")
          .innerJoin(
            "include_category_tree",
            "file_category.category_id",
            "include_category_tree.id",
          )
          .groupBy("file.id")
          .having(
            (eb) => eb.fn.count("include_category_tree.root_id").distinct(),
            "=",
            filters.includeCategoryIds.length,
          )
          .execute()
      : await baseQuery.execute();
  return files.map(toFile);
};

export const setFileEncName = async (
  executor: Executor,
  userId: Uuid,
  fileId: Uuid,
  dekVersion: Date,
  encName: Ciphertext,
) => {
  const { numUpdatedRows } = await executor
    .updateTable("file")
    .set({ encrypted_name: encName })
    .where("id", "=", fileId)
    .where("user_id", "=", userId)
    .where("data_encryption_key_version", "=", dekVersion)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
};

// Returns the IDs of those changed
export const setFilesFavorite = async (
  executor: Executor,
  userId: Uuid,
  fileIds: Uuid[],
  isFavorite: boolean,
) => {
  const files = await executor
    .updateTable("file")
    .set({ is_favorite: isFavorite })
    .where("id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
    .where("user_id", "=", userId)
    .where("is_favorite", "!=", isFavorite)
    .returning("id")
    .execute();
  return files.map(({ id }) => id);
};

export const deleteFiles = async (executor: Executor, fileIds: Uuid[]) => {
  if (fileIds.length > 0) {
    await executor
      .deleteFrom("file")
      .where("id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
      .execute();
  }
};

// Returns only those which haven't been added yet
export const addFilesToCategories = async (
  executor: Executor,
  fileIds: Uuid[],
  categoryIds: Uuid[],
) => {
  return await executor
    .insertInto("file_category")
    .columns(["file_id", "category_id"])
    .expression((eb) =>
      eb
        .selectFrom(["file", "category"])
        .select(["file.id as file_id", "category.id as category_id"])
        .where("file.id", "=", eb.fn.any(eb.val(fileIds)))
        .where("category.id", "=", eb.fn.any(eb.val(categoryIds))),
    )
    .onConflict((oc) => oc.doNothing())
    .returning(["file_id as fileId", "category_id as categoryId"])
    .execute();
};

// Returns only those which have been removed
export const removeFilesFromCategories = async (
  executor: Executor,
  fileIds: Uuid[],
  categoryIds: Uuid[],
) => {
  return await executor
    .deleteFrom("file_category")
    .where("file_id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
    .where("category_id", "=", (eb) => eb.fn.any(eb.val(categoryIds)))
    .returning(["file_id as fileId", "category_id as categoryId"])
    .execute();
};

export const getAllFileCategories = async (executor: Executor, fileId: Uuid) => {
  const categories = await executor
    .selectFrom("file_category")
    .innerJoin("category", "file_category.category_id", "category.id")
    .selectAll("category")
    .where("file_id", "=", fileId)
    .execute();
  return categories.map(toCategory);
};
