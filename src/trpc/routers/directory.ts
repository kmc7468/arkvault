import { z } from "zod";
import { DirectoryService } from "#lib/server/services/index.ts";
import { toDirectoryDto, toFileDto } from "#trpc/dto.ts";
import { router, roleProcedure } from "#trpc/init.server.ts";
import {
  Base64Schema,
  DirectoryIdSchema,
  EncryptedNameSchema,
  IdSchema,
  PositiveIntSchema,
  toCiphertext,
} from "#trpc/schemas.ts";

const directoryRouter = router({
  get: roleProcedure["activeClient"]
    .input(
      z.object({
        id: DirectoryIdSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      const { directory, subDirectories, files } = await DirectoryService.getDirectory(
        ctx.session.userId,
        input.id,
      );
      return {
        metadata: directory && toDirectoryDto(directory),
        subDirectories: subDirectories.map(toDirectoryDto),
        files: files.map(toFileDto),
      };
    }),

  create: roleProcedure["activeClient"]
    .input(
      z.object({
        parent: DirectoryIdSchema,
        mekVersion: PositiveIntSchema,
        dek: Base64Schema,
        dekVersion: z.date(),
        ...EncryptedNameSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await DirectoryService.createDirectory({
        userId: ctx.session.userId,
        parentId: input.parent,
        mekVersion: input.mekVersion,
        encDek: input.dek,
        dekVersion: input.dekVersion,
        encName: toCiphertext(input.name, input.nameIv),
      });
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
      await DirectoryService.renameDirectory(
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
      const { deletedFileIds } = await DirectoryService.deleteDirectories(
        ctx.session.userId,
        input.ids,
      );
      return { deletedFiles: deletedFileIds };
    }),
});

export default directoryRouter;
