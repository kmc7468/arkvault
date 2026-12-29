import createLibAV, { type LibAV, type LibAVStream } from "#vendor/libav/libav.mjs";
import type { ByteSource } from "./byte-source.ts";
import { toEven } from "./size.ts";
import type { LegacyMediaInfo } from "./types.ts";

// Decodes formats which neither browsers nor Mediabunny support

export const LEGACY_AUDIO_SAMPLE_RATE = 48000;
export const LEGACY_AUDIO_CHANNELS = 2;

export interface DecodedVideoFrame {
  type: "video";
  timestamp: number; // Seconds
  data: Uint8Array; // I420
  layout: { offset: number; stride: number }[];
  width: number;
  height: number;
  colorSpace: DecodedColorSpace;
}

interface DecodedColorSpace {
  matrix: "bt709" | "smpte170m" | "bt2020-ncl";
  primaries: "bt709" | "smpte170m" | "bt2020";
  transfer: "bt709" | "smpte170m" | "pq" | "hlg";
}

export interface DecodedAudioFrame {
  type: "audio";
  timestamp: number; // Seconds
  data: Float32Array; // Interleaved
}

const INPUT_NAME = "input";
const READ_LIMIT = 256 * 1024; // 256 KiB
const FALLBACK_FRAME_DURATION = 1 / 30;
const MAX_BACKWARD_JUMP = 1; // Seconds

// Constants of FFmpeg
const AVMEDIA_TYPE_VIDEO = 0;
const AVMEDIA_TYPE_AUDIO = 1;
const AVCOL_SPC_BT709 = 1;
const AVCOL_SPC_UNSPECIFIED = 2;
const AVCOL_SPC_BT2020_NCL = 9;
const AVCOL_TRC_SMPTE2084 = 16;
const AVCOL_TRC_ARIB_STD_B67 = 18;
const AV_PIX_FMT_YUV420P = 0;
const AV_SAMPLE_FMT_FLT = 3;
const AV_CH_LAYOUT_MONO = 0x4;
const AV_CH_LAYOUT_STEREO = 0x3;
const AV_CH_LAYOUT_5POINT1 = 0x3f;
const AVERROR_EAGAIN = -6;
const AVERROR_EOF = -0x20464f45;

const toNumber = (low: number, high: number) => high * 2 ** 32 + (low >>> 0);
const isMissing = (low: number, high: number) => low === 0 && high === -(2 ** 31); // AV_NOPTS_VALUE

interface Decoder {
  context: number;
  packet: number;
  frame: number;
}

const openDecoder = (libav: LibAV, stream: LibAVStream | undefined): Decoder | undefined => {
  if (!stream) return undefined;
  try {
    const [, context, packet, frame] = libav.ff_init_decoder(stream.codec_id, {
      codecpar: stream.codecpar,
      time_base: [stream.time_base_num, stream.time_base_den],
    });
    return { context, packet, frame };
  } catch (e) {
    console.error(e);
    return undefined; // Unknown codec
  }
};

const describeVideo = (libav: LibAV, frame: number) => {
  const aspectRatio =
    libav.AVFrame_sample_aspect_ratio_num(frame) / libav.AVFrame_sample_aspect_ratio_den(frame);
  return {
    width: libav.AVFrame_width(frame),
    height: libav.AVFrame_height(frame),
    pixelFormat: libav.AVFrame_format(frame),
    pixelAspectRatio: aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 1,
  };
};

const describeAudio = (libav: LibAV, frame: number) => {
  const channels = libav.AVFrame_channels(frame);
  return {
    sampleRate: libav.AVFrame_sample_rate(frame),
    sampleFormat: libav.AVFrame_format(frame),
    channelLayout:
      libav.AVFrame_channel_layoutmask(frame) ||
      (channels === 1
        ? AV_CH_LAYOUT_MONO
        : channels === 6
          ? AV_CH_LAYOUT_5POINT1
          : AV_CH_LAYOUT_STEREO),
  };
};

const createFilter = <T extends object>(
  libav: LibAV,
  describe: (libav: LibAV, frame: number) => T,
  createGraph: (description: T) => [graph: number, source: number, sink: number],
  copyoutFrame: "default" | "video_packed",
) => {
  let description: T | undefined;
  let graph = 0;
  let source = 0;
  let sink = 0;

  return (frame: number, decoded: number[], fin: boolean) => {
    const filtered = decoded.flatMap((decodedFrame) => {
      // Broadcasts may change their formats in the middle
      const newDescription = describe(libav, decodedFrame);
      if (JSON.stringify(newDescription) !== JSON.stringify(description)) {
        if (graph) libav.avfilter_graph_free_js(graph);
        description = newDescription;
        [graph, source, sink] = createGraph(newDescription);
      }
      return libav.ff_filter_multi(source, sink, frame, [decodedFrame], { copyoutFrame });
    });
    if (fin && graph) {
      filtered.push(...libav.ff_filter_multi(source, sink, frame, [], { fin, copyoutFrame }));
    }
    return filtered;
  };
};

const createVideoFilter = (libav: LibAV, { time_base_num, time_base_den }: LibAVStream) => {
  // Every frame must have the same size
  let size: string | undefined;

  return createFilter(
    libav,
    describeVideo,
    ({ width, height, pixelFormat, pixelAspectRatio }) => {
      size ??= `${toEven(width * pixelAspectRatio)}:${toEven(height)}`;
      return libav.ff_init_filter_graph(
        `bwdif=mode=send_frame:deint=interlaced,scale=${size}:out_range=tv`,
        {
          type: AVMEDIA_TYPE_VIDEO,
          time_base: [time_base_num, time_base_den],
          width,
          height,
          pix_fmt: pixelFormat,
        },
        { type: AVMEDIA_TYPE_VIDEO, pix_fmt: AV_PIX_FMT_YUV420P },
      );
    },
    "video_packed",
  );
};

const createAudioFilter = (libav: LibAV, { time_base_num, time_base_den }: LibAVStream) =>
  createFilter(
    libav,
    describeAudio,
    ({ sampleRate, sampleFormat, channelLayout }) =>
      libav.ff_init_filter_graph(
        "aresample",
        {
          type: AVMEDIA_TYPE_AUDIO,
          time_base: [time_base_num, time_base_den],
          sample_rate: sampleRate,
          sample_fmt: sampleFormat,
          channel_layout: channelLayout,
        },
        {
          type: AVMEDIA_TYPE_AUDIO,
          sample_rate: LEGACY_AUDIO_SAMPLE_RATE,
          sample_fmt: AV_SAMPLE_FMT_FLT,
          channel_layout: AV_CH_LAYOUT_STEREO,
        },
      ),
    "default",
  );

const createStreamDecoder = (
  libav: LibAV,
  stream: LibAVStream,
  { context, packet, frame }: Decoder,
  createStreamFilter: typeof createVideoFilter | typeof createAudioFilter,
) => {
  const filter = createStreamFilter(libav, stream);
  const timeBase = stream.time_base_num / stream.time_base_den;
  const fallbackDuration = Math.max(1, Math.round(FALLBACK_FRAME_DURATION / timeBase));
  let lastTimestamp: number | undefined;

  const decodePacket = (packets: number[], fin: boolean) => {
    try {
      return libav.ff_decode_multi(context, packet, frame, packets, {
        fin,
        ignoreErrors: true,
        copyoutFrame: "ptr",
      });
    } catch (e) {
      console.warn(e); // Skip corrupted packets
      return [];
    }
  };

  return (packets: number[], fin: boolean) => {
    const decoded = packets.flatMap((packet) => decodePacket([packet], false));
    if (fin) decoded.push(...decodePacket([], true));

    // Some containers such as AVI don't have presentation timestamps
    for (const decodedFrame of decoded) {
      const low = libav.AVFrame_best_effort_timestamp(decodedFrame);
      const high = libav.AVFrame_best_effort_timestamphi(decodedFrame);
      const timestamp = isMissing(low, high)
        ? (lastTimestamp ?? -fallbackDuration) + fallbackDuration
        : toNumber(low, high);
      libav.AVFrame_pts_s(decodedFrame, timestamp | 0);
      libav.AVFrame_ptshi_s(decodedFrame, Math.floor(timestamp / 2 ** 32));
      lastTimestamp = timestamp;
    }

    return filter(frame, decoded, fin).map((filtered) => ({
      ...filtered,
      timestamp:
        (toNumber(filtered.pts, filtered.ptshi) * filtered.time_base_num) / filtered.time_base_den,
    }));
  };
};

// Timestamps restart in the middle of joined recordings
const createTimeline = (startTime: number) => {
  let offset = -startTime;
  let lastTimestamp = 0;
  let lastDuration = 0;

  return (rawTimestamp: number) => {
    let timestamp = rawTimestamp + offset;
    if (timestamp < lastTimestamp - MAX_BACKWARD_JUMP) {
      const expected = lastTimestamp + lastDuration;
      offset += expected - timestamp;
      timestamp = expected;
    }
    lastDuration = Math.max(0, timestamp - lastTimestamp);
    lastTimestamp = timestamp;
    return timestamp;
  };
};

export const getColorSpace = (
  matrix: number,
  transfer: number,
  height: number,
): DecodedColorSpace => {
  if (matrix === AVCOL_SPC_BT2020_NCL) {
    return {
      matrix: "bt2020-ncl",
      primaries: "bt2020",
      transfer:
        transfer === AVCOL_TRC_SMPTE2084
          ? "pq"
          : transfer === AVCOL_TRC_ARIB_STD_B67
            ? "hlg"
            : "bt709", // BT.2020 uses the same curve
    };
  }

  const isHd = matrix === AVCOL_SPC_UNSPECIFIED ? height >= 720 : matrix === AVCOL_SPC_BT709;
  const standard = isHd ? "bt709" : "smpte170m";
  return { matrix: standard, primaries: standard, transfer: standard };
};

const openInput = async (
  libav: LibAV,
  source: ByteSource,
  onProgress?: (progress: number) => void,
) => {
  let readFailure: { reason: unknown } | undefined;
  libav.onblockread = (name, position, length) => {
    const end = Math.min(position + length, source.size);
    (position < end ? source.read(position, end) : Promise.resolve(null)).then(
      (data) => libav.ff_block_reader_dev_send(name, position, data),
      (error) => {
        readFailure ??= { reason: error };
        libav.ff_block_reader_dev_send(name, position, null, { error });
      },
    );
    onProgress?.(position / source.size);
  };
  libav.mkblockreaderdev(INPUT_NAME, source.size);

  try {
    const [formatContext, streams] = await libav.ff_init_demuxer_file(INPUT_NAME);
    const videoStream = streams.find(({ codec_type }) => codec_type === AVMEDIA_TYPE_VIDEO);
    const audioStream = streams.find(({ codec_type }) => codec_type === AVMEDIA_TYPE_AUDIO);
    return {
      formatContext,
      videoStream,
      audioStream,
      videoDecoder: openDecoder(libav, videoStream),
      audioDecoder: openDecoder(libav, audioStream),
    };
  } catch (e) {
    if (readFailure) throw readFailure.reason;
    console.warn(e);
    return null; // Unknown container
  }
};

export const inspectLegacyMedia = async (
  source: ByteSource,
  wasmUrl: string,
): Promise<LegacyMediaInfo> => {
  const input = await openInput(await createLibAV({ wasmurl: wasmUrl }), source);
  return {
    hasAudio: !!input?.audioStream,
    canDecodeVideo: !!input?.videoDecoder,
    canDecodeAudio: !!input?.audioDecoder,
  };
};

export const openLegacyMedia = async (
  source: ByteSource,
  wasmUrl: string,
  onProgress?: (progress: number) => void,
) => {
  const libav = await createLibAV({ wasmurl: wasmUrl });
  const input = await openInput(libav, source, onProgress);
  if (!input?.videoStream || !input.videoDecoder) {
    throw new Error("Unsupported video");
  }
  const { formatContext, videoStream, audioStream, videoDecoder, audioDecoder } = input;

  const videoIndex = videoStream.index;
  const videoMatrix = libav.AVCodecParameters_color_space(videoStream.codecpar);
  const videoTransfer = libav.AVCodecParameters_color_trc(videoStream.codecpar);
  const decodeVideo = createStreamDecoder(libav, videoStream, videoDecoder, createVideoFilter);
  const decodeAudio =
    audioStream &&
    audioDecoder &&
    createStreamDecoder(libav, audioStream, audioDecoder, createAudioFilter);
  const audioIndex = decodeAudio && audioStream.index;

  // In microseconds. Broadcasts and DVDs usually don't start from 0.
  const startLow = libav.AVFormatContext_start_time(formatContext);
  const startHigh = libav.AVFormatContext_start_timehi(formatContext);
  const startTime = isMissing(startLow, startHigh) ? 0 : toNumber(startLow, startHigh) / 1_000_000;

  async function* decode(): AsyncGenerator<DecodedVideoFrame | DecodedAudioFrame, void> {
    const toVideoTimestamp = createTimeline(startTime);
    const toAudioTimestamp = createTimeline(startTime);
    let lastVideoTimestamp = -Infinity;

    const packet = libav.av_packet_alloc();
    while (true) {
      const [result, packets] = await libav.ff_read_frame_multi(formatContext, packet, {
        limit: READ_LIMIT,
        copyoutPacket: "ptr",
      });
      if (result !== 0 && result !== AVERROR_EAGAIN && result !== AVERROR_EOF) {
        throw new Error(`Failed to read the video: ${libav.ff_error(result)}`);
      }
      const fin = result === AVERROR_EOF;

      // Only decoders free packets
      for (const [index, unusedPackets] of Object.entries(packets)) {
        if (Number(index) === videoIndex || Number(index) === audioIndex) continue;
        unusedPackets.forEach((unusedPacket) => libav.av_packet_free_js(unusedPacket));
      }

      for (const frame of decodeVideo(packets[videoIndex] ?? [], fin)) {
        const timestamp = Math.max(0, toVideoTimestamp(frame.timestamp));
        if (timestamp <= lastVideoTimestamp) continue;
        lastVideoTimestamp = timestamp;

        yield {
          type: "video",
          timestamp,
          data: frame.data as Uint8Array,
          layout: frame.layout!,
          width: frame.width!,
          height: frame.height!,
          colorSpace: getColorSpace(videoMatrix, videoTransfer, frame.height!),
        };
      }
      for (const frame of decodeAudio?.(packets[audioIndex!] ?? [], fin) ?? []) {
        const timestamp = toAudioTimestamp(frame.timestamp);
        if (timestamp < 0) continue;

        yield { type: "audio", timestamp, data: frame.data as Float32Array };
      }

      if (fin) break;
    }
  }

  return { hasAudio: !!decodeAudio, decode };
};
