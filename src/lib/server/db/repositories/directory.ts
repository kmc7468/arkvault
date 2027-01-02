import type { Selectable } from "kysely";
import type { Executor, Tx } from "../executor.ts";
import {
  decodeParentId,
  encodeParentId,
  parentIdOperator,
  withDirectoryTrees,
} from "../queries.ts";
import type { Ciphertext, DirectoryTable } from "../schema/index.ts";

export interface Directory {
  id: Uuid;
  parentId: DirectoryId;
  userId: Uuid;
  mekVersion: number;
  encDek: string;
  dekVersion: Date;
  encName: Ciphertext;
  isFavorite: boolean;
}

export type NewDirectory = Omit<Directory, "id" | "isFavorite">;

const toDirectory = (row: Selectable<DirectoryTable>): Directory => ({
  id: row.id,
  parentId: decodeParentId(row.parent_id),
  userId: row.user_id,
  mekVersion: row.master_encryption_key_version,
  encDek: row.encrypted_data_encryption_key,
  dekVersion: row.data_encryption_key_version,
  encName: row.encrypted_name,
  isFavorite: row.is_favorite,
});

export const createDirectory = async (executor: Executor, params: NewDirectory) => {
  const { id } = await executor
    .insertInto("directory")
    .values({
      parent_id: encodeParentId(params.parentId),
      user_id: params.userId,
      master_encryption_key_version: params.mekVersion,
      encrypted_data_encryption_key: params.encDek,
      data_encryption_key_version: params.dekVersion,
      encrypted_name: params.encName,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id };
};

export const getDirectory = async (executor: Executor, userId: Uuid, directoryId: Uuid) => {
  const directory = await executor
    .selectFrom("directory")
    .selectAll()
    .where("id", "=", directoryId)
    .where("user_id", "=", userId)
    .limit(1)
    .executeTakeFirst();
  return directory ? toDirectory(directory) : null;
};

export const lockDirectory = async (trx: Tx, userId: Uuid, directoryId: Uuid) => {
  const directory = await trx
    .selectFrom("directory")
    .select("id")
    .where("id", "=", directoryId)
    .where("user_id", "=", userId)
    .limit(1)
    .forShare()
    .executeTakeFirst();
  return !!directory;
};

// Returns the IDs of those which exist
export const lockDirectories = async (trx: Tx, userId: Uuid, directoryIds: Uuid[]) => {
  const directories = await trx
    .selectFrom("directory")
    .select("id")
    .where("id", "=", (eb) => eb.fn.any(eb.val(directoryIds)))
    .where("user_id", "=", userId)
    .orderBy("id")
    .forShare()
    .execute();
  return directories.map(({ id }) => id);
};

export const getAllDirectoriesByParent = async (
  executor: Executor,
  userId: Uuid,
  parentId: DirectoryId,
) => {
  const directories = await executor
    .selectFrom("directory")
    .selectAll()
    .where("user_id", "=", userId)
    .where("parent_id", parentIdOperator(parentId), encodeParentId(parentId))
    .execute();
  return directories.map(toDirectory);
};

export const getAllFavoriteDirectories = async (executor: Executor, userId: Uuid) => {
  const directories = await executor
    .selectFrom("directory")
    .leftJoin(
      (eb) =>
        eb
          .selectFrom("directory_log")
          .select(["directory_id", (eb) => eb.fn.max("timestamp").as("favorited_at")])
          .where("action", "=", "add-to-favorites")
          .groupBy("directory_id")
          .as("log"),
      (join) => join.onRef("log.directory_id", "=", "directory.id"),
    )
    .selectAll("directory")
    .select("favorited_at")
    .where("user_id", "=", userId)
    .where("is_favorite", "=", true)
    .execute();
  return directories.map((directory) => ({
    ...toDirectory(directory),
    favoritedAt: directory.favorited_at,
  }));
};

export const searchDirectories = async (
  executor: Executor,
  userId: Uuid,
  filters: { ancestorId: DirectoryId; inFavorites: boolean },
) => {
  const directories = await withDirectoryTrees(executor, userId, {
    rootIds: filters.ancestorId !== "root" ? [filters.ancestorId] : [],
    inFavorites: filters.inFavorites,
  })
    .selectFrom("directory")
    .selectAll()
    .where("user_id", "=", userId)
    .$if(filters.ancestorId !== "root", (qb) =>
      qb.where((eb) =>
        eb.exists(eb.selectFrom("directory_tree as dt").whereRef("dt.id", "=", "parent_id")),
      ),
    )
    .$if(filters.inFavorites, (qb) =>
      qb.where((eb) =>
        eb.exists(
          eb.selectFrom("favorite_directory_tree as dt").whereRef("dt.id", "=", "directory.id"),
        ),
      ),
    )
    .execute();
  return directories.map(toDirectory);
};

export const setDirectoryEncName = async (
  executor: Executor,
  userId: Uuid,
  directoryId: Uuid,
  dekVersion: Date,
  encName: Ciphertext,
) => {
  const { numUpdatedRows } = await executor
    .updateTable("directory")
    .set({ encrypted_name: encName })
    .where("id", "=", directoryId)
    .where("user_id", "=", userId)
    .where("data_encryption_key_version", "=", dekVersion)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
};

// Returns the IDs of those changed
export const setDirectoriesFavorite = async (
  executor: Executor,
  userId: Uuid,
  directoryIds: Uuid[],
  isFavorite: boolean,
) => {
  const directories = await executor
    .updateTable("directory")
    .set({ is_favorite: isFavorite })
    .where("id", "=", (eb) => eb.fn.any(eb.val(directoryIds)))
    .where("user_id", "=", userId)
    .where("is_favorite", "!=", isFavorite)
    .returning("id")
    .execute();
  return directories.map(({ id }) => id);
};

export const lockDirectoryTrees = async (trx: Tx, userId: Uuid, rootIds: Uuid[]) => {
  const directories = await withDirectoryTrees(trx, userId, {
    rootIds,
    inFavorites: false,
  })
    .selectFrom("directory")
    .select("id")
    .where("id", "in", (eb) => eb.selectFrom("directory_tree").select("id"))
    .forUpdate()
    .execute();
  return directories.map(({ id }) => id);
};

export const deleteDirectories = async (executor: Executor, directoryIds: Uuid[]) => {
  if (directoryIds.length > 0) {
    await executor
      .deleteFrom("directory")
      .where("id", "=", (eb) => eb.fn.any(eb.val(directoryIds)))
      .execute();
  }
};
