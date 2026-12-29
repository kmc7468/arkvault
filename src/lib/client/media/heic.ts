import pLimit from "p-limit";
import type { HeicRequest, HeicResponse } from "#workers/heic.ts";
import HeicWorker from "#workers/heic.ts?worker";

// Decoded images occupy a lot of memory
const limit = pLimit(1);
let worker: Worker | undefined;

// WebAssembly memory never shrinks
const releaseWorker = () => {
  worker?.terminate();
  worker = undefined;
};

const requestHeicWorker = <T extends Blob | ImageBitmap>(
  request: HeicRequest,
  signal?: AbortSignal,
) =>
  limit(async () => {
    if (signal?.aborted) {
      if (limit.pendingCount === 0) {
        releaseWorker();
      }
      throw signal.reason;
    }

    const currentWorker = (worker ??= new HeicWorker());
    let isReusable = false;

    try {
      const result = await new Promise<T>((resolve, reject) => {
        currentWorker.onmessage = ({ data }: MessageEvent<HeicResponse>) => {
          if ("result" in data) {
            resolve(data.result as T);
          } else {
            reject(data.error);
          }
        };
        currentWorker.onerror = ({ error }) =>
          reject(error ?? new Error("Failed to run the HEIC decoder"));
        currentWorker.postMessage(request);
      });
      isReusable = limit.pendingCount > 0;
      return result;
    } finally {
      if (!isReusable) {
        releaseWorker();
      }
    }
  });

// Chromium can't decode HEIC images
export const isHeic = (contentType: string) => {
  return contentType === "image/heic" || contentType === "image/heif";
};

// Conversions already started aren't aborted
export const convertHeicToJpeg = (url: string, signal?: AbortSignal) => {
  return requestHeicWorker<Blob>({ type: "jpeg", url }, signal);
};

// Larger than thumbnails, but much smaller than the original
export const decodeHeicPreview = (url: string) => {
  return requestHeicWorker<ImageBitmap>({ type: "preview", url });
};
