import { z } from "zod";
import { DirectoryService, FileService } from "#lib/server/services/index.ts";
import { toDirectoryDto, toFileDto } from "#trpc/dto.ts";
import { router, roleProcedure } from "#trpc/init.server.ts";
import { IdSchema } from "#trpc/schemas.ts";

const IdInputSchema = z.object({ id: IdSchema });

const favoritesRouter = router({
  get: roleProcedure["activeClient"].query(async ({ ctx }) => {
    const [directories, files] = await Promise.all([
      DirectoryService.getFavoriteDirectories(ctx.session.userId),
      FileService.getFavoriteFiles(ctx.session.userId),
    ]);
    return {
      directories: directories.map((directory) => ({
        ...toDirectoryDto(directory),
        favoritedAt: directory.favoritedAt,
      })),
      files: files.map((file) => ({ ...toFileDto(file), favoritedAt: file.favoritedAt })),
    };
  }),

  addDirectory: roleProcedure["activeClient"]
    .input(IdInputSchema)
    .mutation(async ({ ctx, input }) => {
      await DirectoryService.setDirectoryFavorite(ctx.session.userId, input.id, true);
    }),

  removeDirectory: roleProcedure["activeClient"]
    .input(IdInputSchema)
    .mutation(async ({ ctx, input }) => {
      await DirectoryService.setDirectoryFavorite(ctx.session.userId, input.id, false);
    }),

  addFile: roleProcedure["activeClient"].input(IdInputSchema).mutation(async ({ ctx, input }) => {
    await FileService.setFileFavorite(ctx.session.userId, input.id, true);
  }),

  removeFile: roleProcedure["activeClient"]
    .input(IdInputSchema)
    .mutation(async ({ ctx, input }) => {
      await FileService.setFileFavorite(ctx.session.userId, input.id, false);
    }),
});

export default favoritesRouter;
