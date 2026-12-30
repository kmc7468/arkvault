import type { Executor, Tx } from "../executor.ts";

interface FileThumbnail {
  id: number;
  fileId: Uuid;
  path: string;
  updatedAt: Date;
  encContentIv: string | null;
}

export interface VideoRendition {
  fileId: Uuid;
  path: string;
  contentType: string;
  videoCodec: string;
  audioCodec: string | null;
  encContentHash: string;
  createdAt: Date;
}

export const getFileThumbnail = async (executor: Executor, userId: Uuid, fileId: Uuid) => {
  const thumbnail = await executor
    .selectFrom("thumbnail")
    .innerJoin("file", "thumbnail.file_id", "file.id")
    .select([
      "thumbnail.id",
      "thumbnail.path",
      "thumbnail.updated_at",
      "thumbnail.encrypted_content_iv",
    ])
    .where("file.id", "=", fileId)
    .where("file.user_id", "=", userId)
    .limit(1)
    .executeTakeFirst();
  return thumbnail
    ? ({
        id: thumbnail.id,
        fileId,
        path: thumbnail.path,
        updatedAt: thumbnail.updated_at,
        encContentIv: thumbnail.encrypted_content_iv,
      } satisfies FileThumbnail)
    : null;
};

export const lockFileThumbnailPath = async (trx: Tx, fileId: Uuid) => {
  const thumbnail = await trx
    .selectFrom("thumbnail")
    .select("path")
    .where("file_id", "=", fileId)
    .limit(1)
    .forUpdate()
    .executeTakeFirst();
  return thumbnail?.path ?? null;
};

export const upsertFileThumbnail = async (
  executor: Executor,
  fileId: Uuid,
  path: string,
  encContentIv: string | null,
) => {
  const values = { path, updated_at: new Date(), encrypted_content_iv: encContentIv };
  const { updated_at } = await executor
    .insertInto("thumbnail")
    .values({ file_id: fileId, ...values })
    .onConflict((oc) => oc.column("file_id").doUpdateSet(values))
    .returning("updated_at")
    .executeTakeFirstOrThrow();
  return { updatedAt: updated_at };
};

export const getVideoRendition = async (executor: Executor, userId: Uuid, fileId: Uuid) => {
  const rendition = await executor
    .selectFrom("video_rendition")
    .innerJoin("file", "video_rendition.file_id", "file.id")
    .select([
      "video_rendition.path",
      "video_rendition.content_type",
      "video_rendition.video_codec",
      "video_rendition.audio_codec",
      "video_rendition.encrypted_content_hash",
      "video_rendition.created_at",
    ])
    .where("file.id", "=", fileId)
    .where("file.user_id", "=", userId)
    .limit(1)
    .executeTakeFirst();
  return rendition
    ? ({
        fileId,
        path: rendition.path,
        contentType: rendition.content_type,
        videoCodec: rendition.video_codec,
        audioCodec: rendition.audio_codec,
        encContentHash: rendition.encrypted_content_hash,
        createdAt: rendition.created_at,
      } satisfies VideoRendition)
    : null;
};

export const getVideoRenditionPaths = async (executor: Executor, fileIds: Uuid[]) => {
  const renditions = await executor
    .selectFrom("video_rendition")
    .select("path")
    .where("file_id", "=", (eb) => eb.fn.any(eb.val(fileIds)))
    .execute();
  return renditions.map(({ path }) => path);
};

export const createVideoRendition = async (
  executor: Executor,
  params: Omit<VideoRendition, "createdAt">,
) => {
  await executor
    .insertInto("video_rendition")
    .values({
      file_id: params.fileId,
      path: params.path,
      content_type: params.contentType,
      video_codec: params.videoCodec,
      audio_codec: params.audioCodec,
      encrypted_content_hash: params.encContentHash,
      created_at: new Date(),
    })
    .execute();
};
