import { goto } from "$app/navigation";
import type { SummarizedFileInfo } from "./types.ts";

const STORAGE_KEY = "viewer-files";

let viewerFileIds: number[] | undefined;

export const isMediaFile = ({ contentType }: Pick<SummarizedFileInfo, "contentType">) => {
  return contentType.startsWith("image/") || contentType.startsWith("video/");
};

// `files` are the files which can be swiped through, in the order of the list
export const openFile = (
  id: number,
  files: Pick<SummarizedFileInfo, "id" | "contentType">[],
  from?: string,
) => {
  viewerFileIds = files.filter(isMediaFile).map(({ id }) => id);
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(viewerFileIds));
  return goto(from ? `/file/${id}?from=${from}` : `/file/${id}`);
};

// Survives reloads, as browsers discard background tabs
export const getViewerFileIds = (id: number) => {
  viewerFileIds ??= JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as number[];
  return viewerFileIds.includes(id) ? viewerFileIds : undefined;
};
