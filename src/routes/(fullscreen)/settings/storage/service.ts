import { formatFileSize } from "#lib/utils/index.ts";

export const formatLimit = (limit: number) => {
  return limit === Infinity ? "무제한" : formatFileSize(limit);
};
