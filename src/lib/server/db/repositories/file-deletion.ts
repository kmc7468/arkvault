import { sql } from "kysely";
import type { Executor } from "../executor.ts";

// Files are deleted from the storage after the transaction is committed
export const enqueueFileDeletions = async (
  executor: Executor,
  paths: (string | null | undefined)[],
) => {
  const values = paths.filter((path) => !!path);
  if (values.length > 0) {
    await executor
      .insertInto("file_deletion_queue")
      .columns(["path", "enqueued_at"])
      .expression((eb) =>
        eb
          .selectFrom(sql<{ path: string }>`unnest(${values}::text[])`.as<"p">(sql`p(path)`))
          .select(["p.path", eb.val(new Date()).as("enqueued_at")]),
      )
      .execute();
  }
};

export const getPendingFileDeletions = async (executor: Executor, limit: number) => {
  return await executor
    .selectFrom("file_deletion_queue")
    .select(["id", "path"])
    .orderBy("id")
    .limit(limit)
    .execute();
};

export const completeFileDeletions = async (executor: Executor, ids: number[]) => {
  if (ids.length > 0) {
    await executor.deleteFrom("file_deletion_queue").where("id", "in", ids).execute();
  }
};
