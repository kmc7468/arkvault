import { page } from "$app/state";

// Only if the file isn't opened from its directory
export const getDirectoryId = (parentId: DirectoryId | undefined) => {
  const { searchParams } = page.shallow?.url ?? page.url;
  return ["category", "gallery", "search", "favorite"].includes(searchParams.get("from") ?? "")
    ? parentId
    : undefined;
};
