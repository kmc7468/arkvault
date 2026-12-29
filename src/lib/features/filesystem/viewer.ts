import { goto } from "$app/navigation";
import type { SummarizedFileInfo } from "./types.ts";

const STORAGE_KEY = "viewer-files";

let viewerFileIds: number[] | undefined;
let openCount = 0;

export const isMediaFile = ({ contentType }: Pick<SummarizedFileInfo, "contentType">) => {
  return contentType.startsWith("image/") || contentType.startsWith("video/");
};

// `files` are the files which can be swiped through, in the order of the list.
// The viewer is opened on top of the current page, which must have `ViewerOverlay`
export const openFile = (
  id: number,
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
export const getViewerFileIds = (id: number) => {
  viewerFileIds ??= JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as number[];
  return viewerFileIds.includes(id) ? viewerFileIds : undefined;
};
