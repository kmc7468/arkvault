import { sql, type Insertable } from "kysely";
import type { Executor } from "../executor.ts";
import type {
  CategoryLogTable,
  DirectoryLogTable,
  FileLogTable,
  HskLogTable,
  MekLogTable,
} from "../schema/index.ts";

type NewLog<T> = Omit<Insertable<T>, "id" | "timestamp">;

export const appendDirectoryLog = async (executor: Executor, log: NewLog<DirectoryLogTable>) => {
  await executor
    .insertInto("directory_log")
    .values({ ...log, timestamp: new Date() })
    .execute();
};

export const appendDirectoryFavoriteLogs = async (
  executor: Executor,
  action: "add-to-favorites" | "remove-from-favorites",
  directoryIds: Uuid[],
) => {
  await executor
    .insertInto("directory_log")
    .columns(["directory_id", "timestamp", "action"])
    .expression((eb) =>
      eb
        .selectFrom("directory")
        .select([
          "id as directory_id",
          eb.val(new Date()).as("timestamp"),
          eb.val(action).as("action"),
        ])
        .where("id", "=", eb.fn.any(eb.val(directoryIds))),
    )
    .execute();
};

export const appendFileLog = async (executor: Executor, log: NewLog<FileLogTable>) => {
  await executor
    .insertInto("file_log")
    .values({ ...log, timestamp: new Date() })
    .execute();
};

export const appendFileFavoriteLogs = async (
  executor: Executor,
  action: "add-to-favorites" | "remove-from-favorites",
  fileIds: Uuid[],
) => {
  await executor
    .insertInto("file_log")
    .columns(["file_id", "timestamp", "action"])
    .expression((eb) =>
      eb
        .selectFrom("file")
        .select(["id as file_id", eb.val(new Date()).as("timestamp"), eb.val(action).as("action")])
        .where("id", "=", eb.fn.any(eb.val(fileIds))),
    )
    .execute();
};

export const appendFileCategoryLogs = async (
  executor: Executor,
  action: "add-to-category" | "remove-from-category",
  changes: { fileId: Uuid; categoryId: Uuid }[],
) => {
  if (changes.length === 0) return;

  const fileIds = changes.map(({ fileId }) => fileId);
  const categoryIds = changes.map(({ categoryId }) => categoryId);
  await executor
    .insertInto("file_log")
    .columns(["file_id", "category_id", "timestamp", "action"])
    .expression((eb) =>
      eb
        .selectFrom(
          sql<{
            file_id: Uuid;
            category_id: Uuid;
          }>`unnest(${fileIds}::uuid[], ${categoryIds}::uuid[])`.as<"c">(
            sql`c(file_id, category_id)`,
          ),
        )
        .select([
          "c.file_id",
          "c.category_id",
          eb.val(new Date()).as("timestamp"),
          eb.val(action).as("action"),
        ]),
    )
    .execute();
};

export const appendCategoryLog = async (executor: Executor, log: NewLog<CategoryLogTable>) => {
  await executor
    .insertInto("category_log")
    .values({ ...log, timestamp: new Date() })
    .execute();
};

export const appendMekLog = async (executor: Executor, log: NewLog<MekLogTable>) => {
  await executor
    .insertInto("master_encryption_key_log")
    .values({ ...log, timestamp: new Date() })
    .execute();
};

export const appendHskLog = async (executor: Executor, log: NewLog<HskLogTable>) => {
  await executor
    .insertInto("hmac_secret_key_log")
    .values({ ...log, timestamp: new Date() })
    .execute();
};
