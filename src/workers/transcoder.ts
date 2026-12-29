import { createBlobSource, createUrlSource } from "#lib/client/media/transcoding/byte-source.ts";
import type { TranscoderRequest, TranscoderResponse } from "#lib/client/media/transcoding/types.ts";

const respond = (response: TranscoderResponse) => self.postMessage(response);

const handleRequest = async (request: TranscoderRequest) => {
  const source =
    typeof request.source === "string"
      ? await createUrlSource(request.source)
      : createBlobSource(request.source);

  if (request.type === "inspect") {
    const { inspectMedia } = await import("#lib/client/media/transcoding/standard.ts");
    return await inspectMedia(source);
  } else if (request.type === "inspect-legacy") {
    const { inspectLegacyMedia } = await import("#lib/client/media/transcoding/legacy.ts");
    return await inspectLegacyMedia(source);
  }

  const onProgress = (progress: number) => respond({ type: "progress", progress });
  if (request.plan.type === "standard") {
    const { convertStandardMedia } = await import("#lib/client/media/transcoding/standard.ts");
    await convertStandardMedia(source, request.plan, request.outputPath, onProgress);
  } else {
    const { convertLegacyMedia } = await import("#lib/client/media/transcoding/legacy.ts");
    await convertLegacyMedia(source, request.outputPath, onProgress);
  }
  return null;
};

self.onmessage = async ({ data }: MessageEvent<TranscoderRequest>) => {
  try {
    respond({ type: "result", result: await handleRequest(data) });
  } catch (e) {
    // Only errors are guaranteed to be cloneable
    respond({ type: "error", error: e instanceof Error ? e : new Error(String(e)) });
  }
};
