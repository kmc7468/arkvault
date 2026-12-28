import {
  Mp4OutputFormat,
  NullTarget,
  Output,
  Quality,
  StreamTarget,
  VideoSample,
  VideoSampleSource,
  canEncodeVideo,
  getFirstEncodableAudioCodec,
  type VideoCodec,
} from "mediabunny";
import { createWritable } from "#lib/client/storage/opfs.ts";
import { CHUNK_SIZE } from "#lib/shared/format/index.ts";

export const VIDEO_QUALITY = new Quality("high");
export const AUDIO_SAMPLE_RATE = 48000;

const VIDEO_CODECS = ["hevc", "avc", "vp9"] as const;
const AUDIO_CODECS = ["aac", "opus"] as const;

export const createOutput = async (path: string) => {
  return new Output({
    format: new Mp4OutputFormat(),
    target: new StreamTarget(await createWritable(path), { chunked: true, chunkSize: CHUNK_SIZE }),
  });
};

// Some devices claim to support codecs that they fail to encode
const tryEncodeVideo = async (codec: VideoCodec, width: number, height: number) => {
  const output = new Output({ format: new Mp4OutputFormat(), target: new NullTarget() });
  try {
    const source = new VideoSampleSource({ codec, quality: VIDEO_QUALITY });
    output.addVideoTrack(source);
    await output.start();

    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")!.fillRect(0, 0, width, height);
    for (let i = 0; i < 3; i++) {
      const sample = new VideoSample(canvas, { timestamp: i / 30, duration: 1 / 30 });
      await source.add(sample);
      sample.close();
    }
    await output.finalize();
    return true;
  } catch (e) {
    console.warn(e);
    await output.cancel().catch(() => {});
    return false;
  }
};

export const selectVideoCodec = async (width: number, height: number) => {
  for (const codec of VIDEO_CODECS) {
    if (
      (await canEncodeVideo(codec, { width, height, quality: VIDEO_QUALITY })) &&
      (await tryEncodeVideo(codec, width, height))
    ) {
      return codec;
    }
  }
  throw new Error("No video encoder available");
};

export const selectAudioCodec = async (numberOfChannels: number) => {
  const codec = await getFirstEncodableAudioCodec([...AUDIO_CODECS], {
    numberOfChannels,
    sampleRate: AUDIO_SAMPLE_RATE,
  });
  if (!codec) {
    throw new Error("No audio encoder available");
  }
  return codec;
};
