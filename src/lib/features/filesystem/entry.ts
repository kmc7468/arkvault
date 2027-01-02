import { trpc } from "#trpc/client.ts";
import { deleteDirectories, invalidateDirectory, renameDirectory } from "./directory.ts";
import { toFileInfo } from "./dto.ts";
import { cacheFile, cacheFiles } from "./file-caching.svelte.ts";
import { bulkInvalidateFiles, deleteFiles, renameFile } from "./file.ts";
import type { SubDirectoryInfo, SummarizedFileInfo } from "./types.ts";

export type Entry =
  ({ type: "directory" } & SubDirectoryInfo) | ({ type: "file" } & SummarizedFileInfo);
type EntryLocation = Pick<Entry, "type" | "id" | "parentId">;

const splitEntries = (entries: EntryLocation[]) => ({
  directories: entries.filter(({ type }) => type === "directory"),
  files: entries.filter(({ type }) => type === "file"),
});

export const renameEntry = async (entry: Entry, newName: string) => {
  if (entry.type === "directory") {
    await renameDirectory(entry, newName);
  } else {
    await renameFile(entry, newName);
  }
};

export const deleteEntries = async (entries: EntryLocation[]) => {
  const { directories, files } = splitEntries(entries);
  await Promise.all([
    directories.length > 0 && deleteDirectories(directories),
    files.length > 0 && deleteFiles(files),
  ]);
};

const getFilesInDirectory = async (directoryId: Uuid) => {
  const { files } = await trpc.search.search.query({ ancestor: directoryId });
  return await Promise.all(files.map(toFileInfo));
};

export const cacheEntries = async (entries: Entry[]) => {
  if (entries.length === 1 && entries[0]!.type === "file") {
    await cacheFile(entries[0]!);
    return;
  }

  const files = (
    await Promise.all(
      entries.map((entry) => (entry.type === "file" ? entry : getFilesInDirectory(entry.id))),
    )
  ).flat();
  // Selected files may also be in selected directories
  const uniqueFiles = [...new Map(files.map((file) => [file.id, file])).values()];
  await cacheFiles(
    uniqueFiles,
    entries.length === 1
      ? "폴더를 앱에 보관했어요."
      : `파일 ${uniqueFiles.length}개를 앱에 보관했어요.`,
  );
};

export const setFavorite = async (entries: EntryLocation[], isFavorite: boolean) => {
  const { directories, files } = splitEntries(entries);
  const ids = { directories: directories.map(({ id }) => id), files: files.map(({ id }) => id) };
  if (isFavorite) {
    await trpc.favorites.add.mutate(ids);
  } else {
    await trpc.favorites.remove.mutate(ids);
  }

  new Set([...entries.map(({ parentId }) => parentId), ...ids.directories]).forEach(
    invalidateDirectory,
  );
  bulkInvalidateFiles(ids.files);
};
