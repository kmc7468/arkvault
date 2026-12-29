import { Kysely } from "kysely";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const up = async (db: Kysely<any>) => {
  // media.ts
  await db.schema
    .createTable("video_rendition")
    .addColumn("id", "integer", (col) => col.primaryKey().generatedAlwaysAsIdentity())
    .addColumn("file_id", "integer", (col) =>
      col.references("file.id").onDelete("cascade").unique().notNull(),
    )
    .addColumn("path", "text", (col) => col.unique().notNull())
    .addColumn("content_type", "text", (col) => col.notNull())
    .addColumn("video_codec", "text", (col) => col.notNull())
    .addColumn("audio_codec", "text")
    .addColumn("encrypted_content_hash", "text", (col) => col.notNull())
    .addColumn("created_at", "timestamp(3)", (col) => col.notNull())
    .execute();
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const down = async (db: Kysely<any>) => {
  await db.deleteFrom("upload_session").where("type", "=", "rendition").execute();
  await db.schema.dropTable("video_rendition").execute();
};
