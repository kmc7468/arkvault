import { Kysely, sql } from "kysely";

const TABLES = [
  "user",
  "client",
  "directory",
  "file",
  "category",
  "user_client_challenge",
  "session_upgrade_challenge",
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const changeIdType = async (db: Kysely<any>, type: "uuid" | "integer") => {
  const { rows: references } = await sql<{
    table: string;
    column: string;
    target: string;
    isNotNull: boolean;
  }>`
    SELECT source.relname AS "table", attname AS "column", target.relname AS "target",
      attnotnull AS "isNotNull"
    FROM pg_constraint
      JOIN pg_class source ON source.oid = conrelid
      JOIN pg_class target ON target.oid = confrelid
      JOIN pg_attribute ON attrelid = conrelid AND attnum = conkey[1]
    WHERE contype = 'f' AND target.relname IN (${sql.join(TABLES)})
  `.execute(db);

  const columns = [
    ...TABLES.map((table) => sql`(${table}, 'id')`),
    ...references.map(({ table, column }) => sql`(${table}, ${column})`),
  ];
  const { rows: constraints } = await sql<{ table: string; name: string; definition: string }>`
    SELECT relname AS "table", conname AS "name", pg_get_constraintdef(c.oid) AS "definition"
    FROM pg_constraint c JOIN pg_class ON pg_class.oid = conrelid
    WHERE contype IN ('p', 'u', 'c', 'f') AND EXISTS (
      SELECT FROM pg_attribute
      WHERE attrelid = conrelid AND attnum = ANY(conkey)
        AND (relname, attname) IN (${sql.join(columns)})
    )
    ORDER BY contype = 'f' -- Foreign keys require the primary keys
  `.execute(db);

  // Existing rows are filled with new IDs
  for (const table of TABLES) {
    await db.schema
      .alterTable(table)
      .addColumn("new_id", type, (col) =>
        type === "uuid"
          ? col.notNull().defaultTo(sql`gen_random_uuid()`)
          : col.notNull().generatedAlwaysAsIdentity(),
      )
      .execute();
  }
  for (const { table, column, target } of references) {
    await db.schema.alterTable(table).addColumn(`new_${column}`, type).execute();
    await sql`
      UPDATE ${sql.table(table)} AS source
      SET ${sql.ref(`new_${column}`)} = target.new_id
      FROM ${sql.table(target)} AS target
      WHERE ${sql.ref(`source.${column}`)} = target.id
    `.execute(db);
  }

  for (const { table, name } of constraints.toReversed()) {
    await db.schema.alterTable(table).dropConstraint(name).execute();
  }
  for (const { table, column, isNotNull } of references) {
    await db.schema.alterTable(table).dropColumn(column).execute();
    await db.schema.alterTable(table).renameColumn(`new_${column}`, column).execute();
    if (isNotNull) {
      await db.schema
        .alterTable(table)
        .alterColumn(column, (col) => col.setNotNull())
        .execute();
    }
  }
  for (const table of TABLES) {
    await db.schema.alterTable(table).dropColumn("id").execute();
    await db.schema.alterTable(table).renameColumn("new_id", "id").execute();
  }
  for (const { table, name, definition } of constraints) {
    await sql`
      ALTER TABLE ${sql.table(table)} ADD CONSTRAINT ${sql.ref(name)} ${sql.raw(definition)}
    `.execute(db);
  }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const up = async (db: Kysely<any>) => {
  await changeIdType(db, "uuid");
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const down = async (db: Kysely<any>) => {
  await changeIdType(db, "integer");
};
