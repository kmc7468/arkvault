import { SortBy, sortEntries } from "#lib/utils/index.ts";

const STORAGE_KEY = "file-sort-by";

let sortBy: SortBy | undefined = $state();

// Shared by all lists of files on this device
export const getFileSortBy = () => {
  return (
    sortBy ?? SortBy[localStorage.getItem(STORAGE_KEY) as keyof typeof SortBy] ?? SortBy.NAME_ASC
  );
};

export const setFileSortBy = (newSortBy: SortBy) => {
  sortBy = newSortBy;
  localStorage.setItem(STORAGE_KEY, SortBy[newSortBy]);
};

export const sortFiles = <T extends { name: string; createdAt?: Date; lastModifiedAt?: Date }>(
  files: T[],
) => {
  return sortEntries(
    files.map((file) => ({
      name: file.name,
      date: file.createdAt ?? file.lastModifiedAt,
      file,
    })),
    getFileSortBy(),
  ).map(({ file }) => file);
};

// Directories don't have dates
export const sortDirectories = <T extends { name: string }>(directories: T[]) => {
  return sortEntries(
    [...directories],
    getFileSortBy() === SortBy.NAME_DESC ? SortBy.NAME_DESC : SortBy.NAME_ASC,
  );
};
