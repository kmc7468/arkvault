import { Kysely, PostgresDialect, sql } from "kysely";
import { Migrator } from "kysely/migration";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import migrations from "#lib/server/db/migrations/index.ts";

const DATABASE_NAME = "migration_test";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: Kysely<any>;
let migrator: Migrator;

const connect = (database: string) => {
  const { host, port, user, password } = inject("database");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Kysely<any>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({ host, port, user, password, database }),
    }),
  });
};

// The database shared by the other tests is always up-to-date
beforeAll(async () => {
  const admin = connect(inject("database").name);
  await sql`CREATE DATABASE ${sql.id(DATABASE_NAME)}`.execute(admin);
  await admin.destroy();

  db = connect(DATABASE_NAME);
  migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
});

afterAll(async () => {
  await db.destroy();

  const admin = connect(inject("database").name);
  await sql`DROP DATABASE ${sql.id(DATABASE_NAME)}`.execute(admin);
  await admin.destroy();
});

const migrateTo = async (name: string) => {
  const { error } = await migrator.migrateTo(name);
  if (error) throw error;
};

const getSchema = async () => {
  const { rows: columns } = await sql`
    SELECT table_name, column_name, data_type, is_nullable, column_default, is_identity
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, column_name
  `.execute(db);
  const { rows: constraints } = await sql`
    SELECT conrelid::regclass::text AS table_name, conname, pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
    ORDER BY table_name, conname
  `.execute(db);
  return { columns, constraints };
};

const insert = async (table: string, values: Record<string, unknown>) => {
  return await db.insertInto(table).values(values).returningAll().executeTakeFirstOrThrow();
};

let sequence = 0;

const entry = (userId: number, name: string, parentId: number | null) => ({
  parent_id: parentId,
  user_id: userId,
  master_encryption_key_version: 1,
  encrypted_data_encryption_key: `dek${++sequence}`,
  data_encryption_key_version: new Date(),
  encrypted_name: { ciphertext: name, iv: "iv" },
});

// Describes the relations between rows by names and paths instead of IDs
const getRelations = async () => {
  const name = (table: string) => sql.raw(`${table}.encrypted_name->>'ciphertext'`);
  const { rows } = await sql`
    SELECT 'directory' AS source, ${name("d")} AS name, ${name("p")} AS target
      FROM directory d LEFT JOIN directory p ON d.parent_id = p.id
    UNION ALL SELECT 'file', ${name("f")}, ${name("p")}
      FROM file f LEFT JOIN directory p ON f.parent_id = p.id
    UNION ALL SELECT 'category', ${name("c")}, ${name("p")}
      FROM category c LEFT JOIN category p ON c.parent_id = p.id
    UNION ALL SELECT 'directory_log', l.action, ${name("d")}
      FROM directory_log l LEFT JOIN directory d ON l.directory_id = d.id
    UNION ALL SELECT 'category_log', l.action, ${name("c")}
      FROM category_log l LEFT JOIN category c ON l.category_id = c.id
    UNION ALL SELECT 'file_log', l.action, concat(${name("f")}, '/', ${name("c")})
      FROM file_log l LEFT JOIN file f ON l.file_id = f.id LEFT JOIN category c ON l.category_id = c.id
    UNION ALL SELECT 'file_category', ${name("f")}, ${name("c")}
      FROM file_category fc JOIN file f ON fc.file_id = f.id JOIN category c ON fc.category_id = c.id
    UNION ALL SELECT 'thumbnail', t.path, concat(${name("d")}, '/', ${name("f")}, '/', ${name("c")})
      FROM thumbnail t LEFT JOIN directory d ON t.directory_id = d.id
        LEFT JOIN file f ON t.file_id = f.id LEFT JOIN category c ON t.category_id = c.id
    UNION ALL SELECT 'video_rendition', r.path, ${name("f")}
      FROM video_rendition r LEFT JOIN file f ON r.file_id = f.id
    UNION ALL SELECT 'upload_session', s.path, concat(${name("d")}, '/', ${name("f")})
      FROM upload_session s LEFT JOIN directory d ON s.parent_id = d.id LEFT JOIN file f ON s.file_id = f.id
    UNION ALL SELECT 'owner', ${name("d")}, u.email
      FROM directory d JOIN "user" u ON d.user_id = u.id
    UNION ALL SELECT 'owner', ${name("f")}, u.email
      FROM file f JOIN "user" u ON f.user_id = u.id
    UNION ALL SELECT 'owner', ${name("c")}, u.email
      FROM category c JOIN "user" u ON c.user_id = u.id
    UNION ALL SELECT 'upload_session_owner', s.path, u.email
      FROM upload_session s JOIN "user" u ON s.user_id = u.id
    UNION ALL SELECT 'user_client', u.email, c.encryption_public_key
      FROM user_client uc JOIN "user" u ON uc.user_id = u.id JOIN client c ON uc.client_id = c.id
    UNION ALL SELECT 'user_client_challenge', concat(x.answer, '/', u.email), c.encryption_public_key
      FROM user_client_challenge x JOIN "user" u ON x.user_id = u.id JOIN client c ON x.client_id = c.id
    UNION ALL SELECT 'session', concat(s.id, '/', u.email), c.encryption_public_key
      FROM session s JOIN "user" u ON s.user_id = u.id LEFT JOIN client c ON s.client_id = c.id
    UNION ALL SELECT 'session_upgrade_challenge', x.answer, c.encryption_public_key
      FROM session_upgrade_challenge x JOIN client c ON x.client_id = c.id
    UNION ALL SELECT 'mek', concat(m.version, '/', m.state), u.email
      FROM master_encryption_key m JOIN "user" u ON m.user_id = u.id
    UNION ALL SELECT 'mek_log', concat(l.action, '/', u.email), c.encryption_public_key
      FROM master_encryption_key_log l JOIN "user" u ON l.user_id = u.id LEFT JOIN client c ON l.action_by = c.id
    UNION ALL SELECT 'client_mek', concat(m.encrypted_key, '/', u.email), c.encryption_public_key
      FROM client_master_encryption_key m JOIN "user" u ON m.user_id = u.id JOIN client c ON m.client_id = c.id
    UNION ALL SELECT 'hsk', h.encrypted_key, u.email
      FROM hmac_secret_key h JOIN "user" u ON h.user_id = u.id
    UNION ALL SELECT 'hsk_log', concat(l.action, '/', u.email), c.encryption_public_key
      FROM hmac_secret_key_log l JOIN "user" u ON l.user_id = u.id LEFT JOIN client c ON l.action_by = c.id
    ORDER BY source, name, target
  `.execute(db);
  return rows;
};

const seed = async () => {
  const now = new Date();
  // The user and the client have different integers as their IDs
  await insert("user", { email: "other", nickname: "other", password: "p" });
  const { id: userId } = await insert("user", { email: "user", nickname: "user", password: "p" });
  const { id: clientId } = await insert("client", {
    encryption_public_key: "enc",
    signature_public_key: "sig",
  });
  await insert("client", { encryption_public_key: "enc2", signature_public_key: "sig2" });
  await insert("user_client", { user_id: userId, client_id: clientId });
  await insert("session", { id: "session1", user_id: userId, created_at: now, last_used_at: now });
  await insert("session", {
    id: "session2",
    user_id: userId,
    client_id: clientId,
    created_at: now,
    last_used_at: now,
  });
  const challenge = { client_id: clientId, answer: "answer", allowed_ip: "ip", expires_at: now };
  await insert("user_client_challenge", { ...challenge, user_id: userId });
  await insert("session_upgrade_challenge", { ...challenge, session_id: "session1" });

  await insert("master_encryption_key", { user_id: userId, version: 1, state: "active" });
  await insert("client_master_encryption_key", {
    user_id: userId,
    client_id: clientId,
    version: 1,
    encrypted_key: "mek",
    encrypted_key_signature: "sig",
  });
  await insert("hmac_secret_key", {
    user_id: userId,
    version: 1,
    state: "active",
    master_encryption_key_version: 1,
    encrypted_key: "hsk",
  });
  const log = { user_id: userId, timestamp: now, action: "create", action_by: clientId };
  await insert("master_encryption_key_log", { ...log, master_encryption_key_version: 1 });
  await insert("hmac_secret_key_log", { ...log, hmac_secret_key_version: 1 });

  const createFile = (name: string, parentId: number | null) =>
    insert("file", {
      ...entry(userId, name, parentId),
      path: `/${name}`,
      content_type: "video/mp4",
      encrypted_content_hash: "hash",
      encrypted_last_modified_at: { ciphertext: "date", iv: "iv" },
    });
  // Rows of different tables share the same integers as their IDs
  const directory1 = await insert("directory", entry(userId, "directory1", null));
  const directory2 = await insert("directory", entry(userId, "directory2", directory1.id));
  const file1 = await createFile("file1", null);
  const file2 = await createFile("file2", directory2.id);
  const category1 = await insert("category", entry(userId, "category1", null));
  const category2 = await insert("category", entry(userId, "category2", category1.id));

  await insert("directory_log", { directory_id: directory2.id, timestamp: now, action: "create" });
  await insert("category_log", { category_id: category2.id, timestamp: now, action: "create" });
  await insert("file_log", { file_id: file1.id, timestamp: now, action: "create" });
  await insert("file_log", {
    file_id: file2.id,
    category_id: category1.id,
    timestamp: now,
    action: "add-to-category",
  });
  await insert("file_category", { file_id: file1.id, category_id: category2.id });
  await insert("file_category", { file_id: file2.id, category_id: category1.id });
  await insert("thumbnail", { directory_id: directory1.id, path: "/t1", updated_at: now });
  await insert("thumbnail", { file_id: file2.id, path: "/t2", updated_at: now });
  await insert("thumbnail", { category_id: category2.id, path: "/t3", updated_at: now });
  await insert("video_rendition", {
    file_id: file2.id,
    path: "/r",
    content_type: "video/mp4",
    video_codec: "avc1",
    encrypted_content_hash: "hash",
    created_at: now,
  });

  const session = { user_id: userId, bitmap: Buffer.alloc(1), total_chunks: 1, expires_at: now };
  await insert("upload_session", {
    ...session,
    id: crypto.randomUUID(),
    type: "file",
    path: "/u1",
    parent_id: directory2.id,
  });
  await insert("upload_session", {
    ...session,
    id: crypto.randomUUID(),
    type: "thumbnail",
    path: "/u2",
    file_id: file1.id,
  });
};

describe("ChangeIdsToUuid", () => {
  it("keeps the rows, their relations, and the constraints in both directions", async () => {
    await migrateTo("1798457400-AddVideoRendition");
    await seed();
    const oldSchema = await getSchema();
    const oldRelations = await getRelations();

    await migrateTo("1798631400-ChangeIdsToUuid");
    const newSchema = await getSchema();
    expect(await getRelations()).toEqual(oldRelations);
    expect(newSchema.constraints).toEqual(oldSchema.constraints);

    for (const table of [
      "user",
      "client",
      "directory",
      "file",
      "category",
      "user_client_challenge",
      "session_upgrade_challenge",
    ]) {
      const rows = await db.selectFrom(table).select("id").execute();
      expect(rows.length).toBeGreaterThan(0);
      for (const { id } of rows) {
        expect(id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
      }
    }

    await migrateTo("1798457400-AddVideoRendition");
    expect(await getRelations()).toEqual(oldRelations);
    expect(await getSchema()).toEqual(oldSchema);
  });
});
