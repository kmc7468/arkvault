import type {
  ConversionPlan,
  LegacyMediaInfo,
  MediaInfo,
  MediaSource,
  TranscoderRequest,
  TranscoderResponse,
} from "./transcoding/types.ts";
import TranscoderWorker from "#workers/transcoder.ts?worker";

interface TranscoderOptions {
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

const runTranscoder = <T extends MediaInfo | LegacyMediaInfo | null>(
  request: TranscoderRequest,
  { onProgress, signal }: TranscoderOptions = {},
) => {
  signal?.throwIfAborted();
  const worker = new TranscoderWorker();

  return new Promise<T>((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    worker.onmessage = ({ data }: MessageEvent<TranscoderResponse>) => {
      switch (data.type) {
        case "progress":
          onProgress?.(data.progress);
          break;
        case "result":
          resolve(data.result as T);
          break;
        case "error":
          reject(data.error);
          break;
      }
    };
    worker.onerror = (event) => reject(event.error ?? new Error("Failed to run the transcoder"));
    worker.postMessage(request);
  }).finally(() => worker.terminate());
};

// Returns `null` if the container isn't supported
export const inspectMedia = async (source: MediaSource, options?: TranscoderOptions) => {
  return await runTranscoder<MediaInfo | null>({ type: "inspect", source }, options);
};

export const inspectLegacyMedia = async (source: MediaSource, options?: TranscoderOptions) => {
  return await runTranscoder<LegacyMediaInfo>({ type: "inspect-legacy", source }, options);
};

// Writes an MP4 file to OPFS
export const convertMedia = async (
  source: MediaSource,
  plan: ConversionPlan,
  outputPath: string,
  options?: TranscoderOptions,
) => {
  await runTranscoder({ type: "convert", source, plan, outputPath }, options);
};

export const canPlayCodec = (codec: string) => {
  return document.createElement("video").canPlayType(`video/mp4; codecs="${codec}"`) !== "";
};
