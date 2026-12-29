import { decodeDisplayP3, decodePreview, type DecodedImage } from "heifer-js";

export interface HeicRequest {
  type: "jpeg" | "preview";
  url: string;
}

export type HeicResponse = { result: Blob | ImageBitmap } | { error: Error };

const JPEG_QUALITY = 0.92;

// Phones take photos in Display P3
const encodeJpeg = async ({ data, width, height }: DecodedImage) => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { alpha: false, colorSpace: "display-p3" });
  if (!context) {
    throw new Error("Failed to convert the image");
  }

  context.putImageData(new ImageData(data, width, height, { colorSpace: "display-p3" }), 0, 0);
  return await canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY });
};

const handleRequest = async ({ type, url }: HeicRequest) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error("Failed to read the file");
  }

  const bytes = await res.bytes();
  if (type === "jpeg") {
    return await encodeJpeg(await decodeDisplayP3(bytes));
  }

  const { data, width, height } = await decodePreview(bytes);
  return await createImageBitmap(new ImageData(data, width, height));
};

self.onmessage = async ({ data }: MessageEvent<HeicRequest>) => {
  try {
    const result = await handleRequest(data);
    self.postMessage({ result } satisfies HeicResponse, {
      transfer: result instanceof ImageBitmap ? [result] : [],
    });
  } catch (e) {
    // Only errors are guaranteed to be cloneable
    const error = e instanceof Error ? e : new Error(String(e));
    self.postMessage({ error } satisfies HeicResponse);
  }
};
