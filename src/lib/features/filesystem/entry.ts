import { deleteDirectory, renameDirectory, setDirectoryFavorite } from "./directory.ts";
import { cacheDirectory, cacheFile } from "./file-caching.svelte.ts";
import { deleteFile, renameFile, setFileFavorite } from "./file.ts";
import type { SubDirectoryInfo, SummarizedFileInfo } from "./types.ts";

export type Entry =
  ({ type: "directory" } & SubDirectoryInfo) | ({ type: "file" } & SummarizedFileInfo);

export const renameEntry = async (entry: Entry, newName: string) => {
  if (entry.type === "directory") {
    await renameDirectory(entry, newName);
  } else {
    await renameFile(entry, newName);
  }
};

export const deleteEntry = async (entry: Entry) => {
  if (entry.type === "directory") {
    await deleteDirectory(entry);
  } else {
    await deleteFile(entry);
  }
};

export const cacheEntry = async (entry: Entry) => {
  if (entry.type === "directory") {
    await cacheDirectory(entry.id);
  } else {
    await cacheFile(entry);
  }
};

export const setEntryFavorite = async (entry: Entry, isFavorite: boolean) => {
  if (entry.type === "directory") {
    await setDirectoryFavorite(entry, isFavorite);
  } else {
    await setFileFavorite(entry, isFavorite);
  }
};
