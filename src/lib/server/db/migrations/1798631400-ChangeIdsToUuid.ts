import { Kysely, sql } from "kysely";

type IdType = "uuid" | "integer";

interface Reference {
  table: string;
  column: string;
  target: (typeof ENTITY_TABLES)[number];
  onDelete?: "cascade" | "set null";
  isNotNull?: boolean;
  isUnique?: boolean;
}

const ENTITY_TABLES = ["directory", "file", "category"] as const;
const CHALLENGE_TABLES = ["user_client_challenge", "session_upgrade_challenge"] as const;

const REFERENCES: Reference[] = [
  // directory.ts
  { table: "directory", column: "parent_id", target: "directory" },
  {
    table: "directory_log",
    column: "directory_id",
    target: "directory",
    onDelete: "cascade",
    isNotNull: true,
  },

  // file.ts
  { table: "file", column: "parent_id", target: "directory" },
  { table: "file_log", column: "file_id", target: "file", onDelete: "cascade", isNotNull: true },
  { table: "file_log", column: "category_id", target: "category", onDelete: "set null" },
  {
    table: "file_category",
    column: "file_id",
    target: "file",
    onDelete: "cascade",
    isNotNull: true,
  },
  {
    table: "file_category",
    column: "category_id",
    target: "category",
    onDelete: "cascade",
    isNotNull: true,
  },

  // category.ts
  { table: "category", column: "parent_id", target: "category", onDelete: "cascade" },
  {
    table: "category_log",
    column: "category_id",
    target: "category",
    onDelete: "cascade",
    isNotNull: true,
  },

  // media.ts
  {
    table: "thumbnail",
    column: "directory_id",
    target: "directory",
    onDelete: "cascade",
    isUnique: true,
  },
  { table: "thumbnail", column: "file_id", target: "file", onDelete: "cascade", isUnique: true },
  {
    table: "thumbnail",
    column: "category_id",
    target: "category",
    onDelete: "cascade",
    isUnique: true,
  },
  {
    table: "video_rendition",
    column: "file_id",
    target: "file",
    onDelete: "cascade",
    isNotNull: true,
    isUnique: true,
  },

  // upload.ts
  { table: "upload_session", column: "parent_id", target: "directory" },
  { table: "upload_session", column: "file_id", target: "file" },
];

// Existing rows are filled with new IDs
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const addIdColumn = async (db: Kysely<any>, table: string, column: string, type: IdType) => {
  await db.schema
    .alterTable(table)
    .addColumn(column, type, (col) =>
      type === "uuid"
        ? col.notNull().defaultTo(sql`gen_random_uuid()`)
        : col.notNull().generatedAlwaysAsIdentity(),
    )
    .execute();
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const changeIdType = async (db: Kysely<any>, type: IdType) => {
  for (const table of ENTITY_TABLES) {
    await addIdColumn(db, table, "new_id", type);
  }
  for (const { table, column, target } of REFERENCES) {
    await db.schema.alterTable(table).addColumn(`new_${column}`, type).execute();
    await sql`
      UPDATE ${sql.table(table)} AS source
      SET ${sql.ref(`new_${column}`)} = target.new_id
      FROM ${sql.table(target)} AS target
      WHERE ${sql.ref(`source.${column}`)} = target.id
    `.execute(db);
  }

  // Constraints including the columns are dropped together
  for (const { table, column } of REFERENCES) {
    await db.schema.alterTable(table).dropColumn(column).execute();
    await db.schema.alterTable(table).renameColumn(`new_${column}`, column).execute();
  }
  for (const table of ENTITY_TABLES) {
    await db.schema.alterTable(table).dropColumn("id").execute();
    await db.schema.alterTable(table).renameColumn("new_id", "id").execute();
  }
  for (const table of CHALLENGE_TABLES) {
    await db.schema.alterTable(table).dropColumn("id").execute();
    await addIdColumn(db, table, "id", type);
  }

  for (const table of [...ENTITY_TABLES, ...CHALLENGE_TABLES]) {
    await db.schema.alterTable(table).addPrimaryKeyConstraint(`${table}_pkey`, ["id"]).execute();
  }
  for (const { table, column, target, onDelete, isNotNull, isUnique } of REFERENCES) {
    if (isNotNull) {
      await db.schema
        .alterTable(table)
        .alterColumn(column, (col) => col.setNotNull())
        .execute();
    }
    if (isUnique) {
      await db.schema
        .alterTable(table)
        .addUniqueConstraint(`${table}_${column}_key`, [column])
        .execute();
    }
    await db.schema
      .alterTable(table)
      .addForeignKeyConstraint(`${table}_${column}_fkey`, [column], target, ["id"])
      .onDelete(onDelete ?? "no action")
      .execute();
  }
  await db.schema
    .alterTable("file_category")
    .addPrimaryKeyConstraint("file_category_pk", ["file_id", "category_id"])
    .execute();
  await db.schema
    .alterTable("thumbnail")
    .addCheckConstraint(
      "thumbnail_ck01",
      sql`(file_id IS NOT NULL)::integer + (directory_id IS NOT NULL)::integer + (category_id IS NOT NULL)::integer = 1`,
    )
    .execute();
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const up = async (db: Kysely<any>) => {
  await changeIdType(db, "uuid");
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const down = async (db: Kysely<any>) => {
  await changeIdType(db, "integer");
};
