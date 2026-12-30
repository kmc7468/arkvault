import { authorize } from "#lib/server/auth.ts";
import { handleAppErrors } from "#lib/server/http.ts";
import { FileService } from "#lib/server/services/index.ts";
import { getContentRangeHeader, parseRangeHeader, UPDATED_AT_HEADER } from "#lib/shared/http.ts";
import type { RequestEvent, RequestHandler } from "./$types";

type ContentStream = Awaited<ReturnType<typeof FileService.getFileStream>> & { updatedAt?: Date };

const streamGetters = {
  thumbnail: FileService.getFileThumbnailStream,
  rendition: FileService.getVideoRenditionStream,
};

const downloadHandler = async ({ locals, params, request }: RequestEvent) => {
  const { userId } = await authorize(locals, "activeClient");
  const { id, variant } = params;

  const getStream = variant ? streamGetters[variant] : FileService.getFileStream;
  const { encContentStream, range, isRangeRequest, updatedAt }: ContentStream = await getStream(
    userId,
    id,
    parseRangeHeader(request.headers.get("Range")),
  );
  return {
    stream: encContentStream,
    status: isRangeRequest ? 206 : 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(range.end - range.start + 1),
      "Content-Type": "application/octet-stream",
      ...(isRangeRequest ? getContentRangeHeader(range) : {}),
      ...(updatedAt ? { [UPDATED_AT_HEADER]: updatedAt.toISOString() } : {}),
    },
  };
};

export const GET: RequestHandler = handleAppErrors(async (event) => {
  const { stream, ...init } = await downloadHandler(event);
  return new Response(stream as ReadableStream, init);
});

export const HEAD: RequestHandler = handleAppErrors(async (event) => {
  const { stream, ...init } = await downloadHandler(event);
  await stream.cancel();
  return new Response(null, init);
});
