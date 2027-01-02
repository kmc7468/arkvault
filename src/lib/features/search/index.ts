import {
  getDirectoryInfo,
  getFileInfo,
  isExistingFileInfo,
  isLocalDirectoryInfo,
  type FileInfo,
  type LocalDirectoryInfo,
} from "#lib/features/filesystem/index.ts";
import { trpc } from "#trpc/client.ts";

export interface CategoryFilter {
  included: Uuid[];
  excluded: Uuid[];
}

export interface SearchFilter {
  ancestorId: DirectoryId;
  inFavorites: boolean;
  categories: CategoryFilter;
}

export interface SearchResult {
  directories: LocalDirectoryInfo[];
  files: FileInfo[];
}

export const search = async (filter: SearchFilter) => {
  const { directories: directoriesRaw, files: filesRaw } = await trpc.search.search.query({
    ancestor: filter.ancestorId,
    inFavorites: filter.inFavorites,
    includeCategories: filter.categories.included,
    excludeCategories: filter.categories.excluded,
  });
  const [directories, files] = await Promise.all([
    Promise.all(
      directoriesRaw.map((directory) =>
        getDirectoryInfo(directory.id, { serverResponse: directory }),
      ),
    ),
    Promise.all(filesRaw.map((file) => getFileInfo(file.id, { serverResponse: file }))),
  ]);
  return {
    directories: directories.filter(isLocalDirectoryInfo),
    files: files.filter(isExistingFileInfo),
  } satisfies SearchResult;
};
