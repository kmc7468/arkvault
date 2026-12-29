import { getLocalFileInfos } from "#lib/features/filesystem/index.ts";
import type { PageLoad } from "./$types";

export const load: PageLoad = async ({ parent }) => {
  await parent(); // Wait for the key guard
  return { localFiles: await getLocalFileInfos() };
};
