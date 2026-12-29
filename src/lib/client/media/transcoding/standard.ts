import { ALL_FORMATS, Conversion, CustomSource, Input } from "mediabunny";
import type { ByteSource } from "./byte-source.ts";
import {
  AUDIO_SAMPLE_RATE,
  VIDEO_QUALITY,
  createOutput,
  selectAudioCodec,
  selectVideoCodec,
} from "./output.ts";
import { toEven } from "./size.ts";
import type { ConversionPlan, MediaInfo } from "./types.ts";

const MAX_AUDIO_CHANNELS = 2;

const createInput = ({ size, read }: ByteSource) => {
  return new Input({
    formats: ALL_FORMATS,
    source: new CustomSource({ getSize: () => size, read, prefetchProfile: "fileSystem" }),
  });
};

// Loads the decoders lazily, as they are large and rarely needed
const getAudioTrack = async (input: Input) => {
  const track = await input.getPrimaryAudioTrack();
  const codec = await track?.getCodec();
  if (codec === "ac3" || codec === "eac3") {
    const { registerAc3Decoder } = await import("@mediabunny/ac3");
    registerAc3Decoder();
  } else if (codec === "dts") {
    const { registerDtsDecoder } = await import("@mediabunny/dts");
    registerDtsDecoder();
  }
  return track;
};

export const inspectMedia = async (source: ByteSource): Promise<MediaInfo | null> => {
  const input = createInput(source);
  if (!(await input.canRead())) return null;

  const videoTrack = await input.getPrimaryVideoTrack();
  const audioTrack = await getAudioTrack(input);
  return {
    hasVideo: !!videoTrack,
    hasAudio: !!audioTrack,
    videoCodec: (await videoTrack?.getCodecParameterString()) ?? undefined,
    audioCodec: (await audioTrack?.getCodecParameterString()) ?? undefined,
    canDecodeVideo: !!(await videoTrack?.canDecode()),
    canDecodeAudio: !!(await audioTrack?.canDecode()),
  };
};

export const convertStandardMedia = async (
  source: ByteSource,
  { transcodesVideo, transcodesAudio }: Extract<ConversionPlan, { type: "standard" }>,
  outputPath: string,
  onProgress: (progress: number) => void,
) => {
  const input = createInput(source);
  const videoTrack = await input.getPrimaryVideoTrack();
  const audioTrack = await getAudioTrack(input);
  if (!videoTrack) {
    throw new Error("Video track not found");
  }

  const width = toEven(await videoTrack.getDisplayWidth());
  const height = toEven(await videoTrack.getDisplayHeight());
  const numberOfChannels = Math.min(
    (await audioTrack?.getNumberOfChannels()) ?? MAX_AUDIO_CHANNELS,
    MAX_AUDIO_CHANNELS,
  );

  const conversion = await Conversion.init({
    input,
    output: await createOutput(outputPath),
    tracks: "primary",
    video: transcodesVideo
      ? {
          codec: await selectVideoCodec(width, height),
          quality: VIDEO_QUALITY,
          width,
          height,
          fit: "fill",
        }
      : {},
    audio: transcodesAudio
      ? {
          codec: await selectAudioCodec(numberOfChannels),
          numberOfChannels,
          sampleRate: AUDIO_SAMPLE_RATE,
        }
      : {},
  });
  if (
    !conversion.isValid ||
    !conversion.utilizedTracks.includes(videoTrack) ||
    (audioTrack && !conversion.utilizedTracks.includes(audioTrack))
  ) {
    throw new Error("Unsupported tracks");
  }

  conversion.onProgress = onProgress;
  await conversion.execute();
};
