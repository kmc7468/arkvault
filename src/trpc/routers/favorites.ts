import { z } from "zod";
import { DirectoryService, FileService } from "#lib/server/services/index.ts";
import { toDirectoryDto, toFileDto } from "#trpc/dto.ts";
import { router, roleProcedure } from "#trpc/init.server.ts";
import { IdSchema } from "#trpc/schemas.ts";

const EntriesSchema = z.object({
  directories: IdSchema.array().default([]),
  files: IdSchema.array().default([]),
});

const setFavorite = async (
  userId: Uuid,
  { directories, files }: z.infer<typeof EntriesSchema>,
  isFavorite: boolean,
) => {
  await DirectoryService.setDirectoriesFavorite(userId, directories, isFavorite);
  await FileService.setFilesFavorite(userId, files, isFavorite);
};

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

  add: roleProcedure["activeClient"].input(EntriesSchema).mutation(async ({ ctx, input }) => {
    await setFavorite(ctx.session.userId, input, true);
  }),

  remove: roleProcedure["activeClient"].input(EntriesSchema).mutation(async ({ ctx, input }) => {
    await setFavorite(ctx.session.userId, input, false);
  }),
});

export default favoritesRouter;
