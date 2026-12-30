export type FileViewMode = "list" | "grid";

const STORAGE_KEY = "file-view-mode";

let viewMode: FileViewMode | undefined = $state();

// Shared by all directories and categories on this device
export const getFileViewMode = (): FileViewMode => {
  return viewMode ?? (localStorage.getItem(STORAGE_KEY) === "grid" ? "grid" : "list");
};

export const setFileViewMode = (newViewMode: FileViewMode) => {
  viewMode = newViewMode;
  localStorage.setItem(STORAGE_KEY, newViewMode);
};
