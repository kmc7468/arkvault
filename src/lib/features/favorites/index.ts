import {
  getDirectoryInfo,
  getFileInfo,
  isExistingFileInfo,
  isLocalDirectoryInfo,
  type LocalDirectoryInfo,
  type SummarizedFileInfo,
} from "#lib/features/filesystem/index.ts";
import { trpc } from "#trpc/client.ts";

// `details` are updated in place
export type Favorite = { favoritedAt: Date | null } & (
  { type: "directory"; details: LocalDirectoryInfo } | { type: "file"; details: SummarizedFileInfo }
);

// Returns those added last first
export const getFavorites = async (): Promise<Favorite[]> => {
  const favorites = await trpc.favorites.get.query();
  const [directories, files] = await Promise.all([
    Promise.all(
      favorites.directories.map(async ({ favoritedAt, ...directory }) => ({
        favoritedAt,
        details: await getDirectoryInfo(directory.id, { serverResponse: directory }),
      })),
    ),
    Promise.all(
      favorites.files.map(async ({ favoritedAt, ...file }) => ({
        favoritedAt,
        details: await getFileInfo(file.id, { serverResponse: file }),
      })),
    ),
  ]);
  return [
    ...directories.flatMap(({ favoritedAt, details }) =>
      isLocalDirectoryInfo(details) ? [{ type: "directory" as const, favoritedAt, details }] : [],
    ),
    ...files.flatMap(({ favoritedAt, details }) =>
      isExistingFileInfo(details) ? [{ type: "file" as const, favoritedAt, details }] : [],
    ),
  ].sort((a, b) => (b.favoritedAt?.getTime() ?? 0) - (a.favoritedAt?.getTime() ?? 0));
};
