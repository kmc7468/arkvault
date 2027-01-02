import { z } from "zod";
import { FileService } from "#lib/server/services/index.ts";
import { toFileDto, toFileWithCategoriesDto } from "#trpc/dto.ts";
import { router, roleProcedure } from "#trpc/init.server.ts";
import {
  Base64Schema,
  EncryptedNameSchema,
  IdSchema,
  PositiveIntSchema,
  toCiphertext,
} from "#trpc/schemas.ts";

const fileRouter = router({
  get: roleProcedure["activeClient"]
    .input(
      z.object({
        id: IdSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      return toFileWithCategoriesDto(await FileService.getFile(ctx.session.userId, input.id));
    }),

  bulkGet: roleProcedure["activeClient"]
    .input(
      z.object({
        ids: IdSchema.array(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const files = await FileService.getFiles(ctx.session.userId, input.ids);
      return files.map(toFileWithCategoriesDto);
    }),

  list: roleProcedure["activeClient"].query(async ({ ctx }) => {
    return await FileService.getAllFileIds(ctx.session.userId);
  }),

  listByHash: roleProcedure["activeClient"]
    .input(
      z.object({
        hskVersion: PositiveIntSchema,
        contentHmac: Base64Schema,
      }),
    )
    .query(async ({ ctx, input }) => {
      return await FileService.getFileIdsByContentHmac(
        ctx.session.userId,
        input.hskVersion,
        input.contentHmac,
      );
    }),

  listWithoutThumbnail: roleProcedure["activeClient"].query(async ({ ctx }) => {
    const files = await FileService.getFilesWithoutThumbnail(ctx.session.userId);
    return files.map(toFileDto);
  }),

  rename: roleProcedure["activeClient"]
    .input(
      z.object({
        id: IdSchema,
        dekVersion: z.date(),
        ...EncryptedNameSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await FileService.renameFile(
        ctx.session.userId,
        input.id,
        input.dekVersion,
        toCiphertext(input.name, input.nameIv),
      );
    }),

  bulkDelete: roleProcedure["activeClient"]
    .input(
      z.object({
        ids: IdSchema.array(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await FileService.deleteFiles(ctx.session.userId, input.ids);
    }),

  thumbnail: roleProcedure["activeClient"]
    .input(
      z.object({
        id: IdSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      const { updatedAt } = await FileService.getFileThumbnail(ctx.session.userId, input.id);
      return { updatedAt };
    }),

  rendition: roleProcedure["activeClient"]
    .input(
      z.object({
        id: IdSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      const rendition = await FileService.getVideoRendition(ctx.session.userId, input.id);
      return rendition && { contentType: rendition.contentType };
    }),
});

export default fileRouter;
