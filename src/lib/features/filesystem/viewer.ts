import { goto } from "$app/navigation";
import { page } from "$app/state";
import type { SummarizedFileInfo } from "./types.ts";

const STORAGE_KEY = "viewer-files";

let viewerFileIds: Uuid[] | undefined;
let openCount = 0;

export const isMediaFile = ({ contentType }: Pick<SummarizedFileInfo, "contentType">) => {
  return contentType.startsWith("image/") || contentType.startsWith("video/");
};

// `files` are the files which can be swiped through, in the order of the list.
// The viewer is opened on top of the current page, which must have `ViewerOverlay`
export const openFile = (
  id: Uuid,
  files: Pick<SummarizedFileInfo, "id" | "contentType">[],
  from?: string,
) => {
  viewerFileIds = files.filter(isMediaFile).map(({ id }) => id);
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(viewerFileIds));

  const isMedia = viewerFileIds.includes(id);
  if (isMedia) {
    openCount++;
  }
  return goto(from ? `/file/${id}?from=${from}` : `/file/${id}`, { shallow: isMedia });
};

export const getViewerOpenCount = () => openCount;

// Survives reloads, as browsers discard background tabs
export const getViewerFileIds = (id: Uuid) => {
  viewerFileIds ??= JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as Uuid[];
  return viewerFileIds.includes(id) ? viewerFileIds : undefined;
};

// Only if the file isn't opened from its directory
export const getDirectoryId = (parentId: DirectoryId | undefined) => {
  const { searchParams } = page.shallow?.url ?? page.url;
  return ["category", "gallery", "search", "favorite"].includes(searchParams.get("from") ?? "")
    ? parentId
    : undefined;
};
