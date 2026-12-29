import pLimit from "p-limit";
import type { HeicRequest, HeicResponse } from "#workers/heic.ts";
import HeicWorker from "#workers/heic.ts?worker";

// Decoded images occupy a lot of memory
const limit = pLimit(1);
let worker: Worker | undefined;

const requestHeicWorker = <T extends Blob | ImageBitmap>(request: HeicRequest) =>
  limit(async () => {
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
      // WebAssembly memory never shrinks
      if (!isReusable) {
        worker = undefined;
        currentWorker.terminate();
      }
    }
  });

// Chromium can't decode HEIC images
export const isHeic = (contentType: string) => {
  return contentType === "image/heic" || contentType === "image/heif";
};

export const convertHeicToJpeg = (url: string) => {
  return requestHeicWorker<Blob>({ type: "jpeg", url });
};

// Larger than thumbnails, but much smaller than the original
export const decodeHeicPreview = (url: string) => {
  return requestHeicWorker<ImageBitmap>({ type: "preview", url });
};
