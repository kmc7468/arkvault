import {
  AudioSample,
  AudioSampleSource,
  Quality,
  VideoSample,
  VideoSampleSource,
} from "mediabunny";
import wasmUrl from "#vendor/libav/libav.wasm?url";
import type { ByteSource } from "./byte-source.ts";
import {
  LEGACY_AUDIO_CHANNELS,
  LEGACY_AUDIO_SAMPLE_RATE,
  inspectLegacyMedia as doInspectLegacyMedia,
  openLegacyMedia,
  type DecodedAudioFrame,
  type DecodedVideoFrame,
} from "./legacy-decoder.ts";
import { VIDEO_QUALITY, createOutput, selectAudioCodec, selectVideoCodec } from "./output.ts";

const addVideoFrame = async (source: VideoSampleSource, frame: DecodedVideoFrame) => {
  const sample = new VideoSample(frame.data as Uint8Array<ArrayBuffer>, {
    format: "I420",
    codedWidth: frame.width,
    codedHeight: frame.height,
    layout: frame.layout,
    timestamp: frame.timestamp,
    colorSpace: {
      matrix: frame.matrix,
      primaries: frame.matrix,
      transfer: frame.matrix,
      fullRange: false,
    },
  });
  await source.add(sample);
  sample.close();
};

const addAudioFrame = async (source: AudioSampleSource, frame: DecodedAudioFrame) => {
  const sample = new AudioSample({
    data: frame.data as Float32Array<ArrayBuffer>,
    format: "f32",
    numberOfChannels: LEGACY_AUDIO_CHANNELS,
    sampleRate: LEGACY_AUDIO_SAMPLE_RATE,
    timestamp: frame.timestamp,
  });
  await source.add(sample);
  sample.close();
};

export const inspectLegacyMedia = async (source: ByteSource) => {
  return await doInspectLegacyMedia(source, wasmUrl);
};

export const convertLegacyMedia = async (
  source: ByteSource,
  outputPath: string,
  onProgress: (progress: number) => void,
) => {
  const { hasAudio, decode } = await openLegacyMedia(source, wasmUrl, onProgress);
  const output = await createOutput(outputPath);

  let videoSource: VideoSampleSource | undefined;
  let audioSource: AudioSampleSource | undefined;
  const pendingAudioFrames: DecodedAudioFrame[] = [];

  for await (const frame of decode()) {
    if (!videoSource) {
      // The size is unknown until the first frame is decoded
      if (frame.type === "audio") {
        pendingAudioFrames.push(frame);
        continue;
      }

      videoSource = new VideoSampleSource({
        codec: await selectVideoCodec(frame.width, frame.height),
        quality: VIDEO_QUALITY,
      });
      output.addVideoTrack(videoSource);
      if (hasAudio) {
        audioSource = new AudioSampleSource({
          codec: await selectAudioCodec(LEGACY_AUDIO_CHANNELS),
          quality: new Quality("high"),
        });
        output.addAudioTrack(audioSource);
      }
      await output.start();

      for (const audioFrame of pendingAudioFrames.splice(0)) {
        await addAudioFrame(audioSource!, audioFrame);
      }
    }

    if (frame.type === "video") {
      await addVideoFrame(videoSource, frame);
    } else {
      await addAudioFrame(audioSource!, frame);
    }
  }

  if (!videoSource) {
    throw new Error("No video frames");
  }
  await output.finalize();
};
