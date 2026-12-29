import mime from "mime";

const DEFAULT_CONTENT_TYPE = "application/octet-stream";

// Browsers may report no type or a nonstandard one, which the server rejects
export const getContentType = ({ name, type }: Pick<File, "name" | "type">) => {
  if (type !== DEFAULT_CONTENT_TYPE && mime.getExtension(type)) return type;
  return mime.getType(name) ?? DEFAULT_CONTENT_TYPE;
};
