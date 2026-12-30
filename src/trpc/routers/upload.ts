import mime from "mime";
import { z } from "zod";
import { UploadService } from "#lib/server/services/index.ts";
import { router, roleProcedure } from "#trpc/init.server.ts";
import {
  Base64Schema,
  DirectoryIdSchema,
  EncryptedNameSchema,
  IdSchema,
  PositiveIntSchema,
  toCiphertext,
} from "#trpc/schemas.ts";

// Codec strings in RFC 6381 (e.g. hvc1.1.6.L93.B0)
const CodecSchema = z
  .string()
  .max(64)
  .regex(/^[\w-]+(\.[\w-]+)*$/);

const uploadRouter = router({
  startFileUpload: roleProcedure["activeClient"]
    .input(
      z
        .object({
          chunks: PositiveIntSchema,
          parent: DirectoryIdSchema,
          mekVersion: PositiveIntSchema,
          dek: Base64Schema,
          dekVersion: z.date(),
          hskVersion: PositiveIntSchema.optional(),
          contentType: z
            .string()
            .trim()
            .nonempty()
            .refine((value) => mime.getExtension(value) !== null),
          ...EncryptedNameSchema,
          createdAt: Base64Schema.optional(),
          createdAtIv: Base64Schema.optional(),
          lastModifiedAt: Base64Schema,
          lastModifiedAtIv: Base64Schema,
        })
        .refine(({ createdAt, createdAtIv }) => !createdAt === !createdAtIv, {
          message: "createdAt and createdAtIv must be provided together",
        }),
    )
    .mutation(async ({ ctx, input }) => {
      return await UploadService.startFileUpload({
        userId: ctx.session.userId,
        totalChunks: input.chunks,
        parentId: input.parent,
        mekVersion: input.mekVersion,
        encDek: input.dek,
        dekVersion: input.dekVersion,
        hskVersion: input.hskVersion ?? null,
        contentType: input.contentType,
        encName: toCiphertext(input.name, input.nameIv),
        encCreatedAt:
          input.createdAt && input.createdAtIv
            ? toCiphertext(input.createdAt, input.createdAtIv)
            : null,
        encLastModifiedAt: toCiphertext(input.lastModifiedAt, input.lastModifiedAtIv),
      });
    }),

  completeFileUpload: roleProcedure["activeClient"]
    .input(
      z.object({
        uploadId: IdSchema,
        contentHmac: Base64Schema.optional(),
        encContentHash: Base64Schema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { fileId } = await UploadService.completeFileUpload(
        ctx.session.userId,
        input.uploadId,
        input.contentHmac ?? null,
        input.encContentHash,
      );
      return { file: fileId };
    }),

  startFileThumbnailUpload: roleProcedure["activeClient"]
    .input(
      z.object({
        file: IdSchema,
        dekVersion: z.date(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return await UploadService.startFileThumbnailUpload(
        ctx.session.userId,
        input.file,
        input.dekVersion,
      );
    }),

  completeFileThumbnailUpload: roleProcedure["activeClient"]
    .input(
      z.object({
        uploadId: IdSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return await UploadService.completeFileThumbnailUpload(ctx.session.userId, input.uploadId);
    }),

  startVideoRenditionUpload: roleProcedure["activeClient"]
    .input(
      z.object({
        file: IdSchema,
        dekVersion: z.date(),
        chunks: PositiveIntSchema,
        contentType: z.literal("video/mp4"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return await UploadService.startVideoRenditionUpload({
        userId: ctx.session.userId,
        fileId: input.file,
        dekVersion: input.dekVersion,
        totalChunks: input.chunks,
        contentType: input.contentType,
      });
    }),

  completeVideoRenditionUpload: roleProcedure["activeClient"]
    .input(
      z.object({
        uploadId: IdSchema,
        encContentHash: Base64Schema,
        videoCodec: CodecSchema,
        audioCodec: CodecSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await UploadService.completeVideoRenditionUpload(
        ctx.session.userId,
        input.uploadId,
        input.encContentHash,
        { videoCodec: input.videoCodec, audioCodec: input.audioCodec ?? null },
      );
    }),
});

export default uploadRouter;
