// Only what we use. Pointers are represented as numbers.

export interface LibAVStream {
  index: number;
  codecpar: number;
  codec_type: number;
  codec_id: number;
  time_base_num: number;
  time_base_den: number;
}

export interface LibAVFrame {
  data: Uint8Array | Float32Array;
  layout?: { offset: number; stride: number }[];
  width?: number;
  height?: number;
  channels?: number;
  sample_rate?: number;
  nb_samples?: number;
  pts: number;
  ptshi: number;
  time_base_num: number;
  time_base_den: number;
}

interface FilterIOSettings {
  type: number;
  time_base?: [number, number];
  width?: number;
  height?: number;
  pix_fmt?: number;
  sample_rate?: number;
  sample_fmt?: number;
  channel_layout?: number;
}

export interface LibAV {
  onblockread?: (name: string, position: number, length: number) => void;
  mkblockreaderdev(name: string, size: number): void;
  ff_block_reader_dev_send(
    name: string,
    position: number,
    data: Uint8Array | null,
    options?: { error?: unknown },
  ): void;

  ff_init_demuxer_file(name: string): Promise<[context: number, streams: LibAVStream[]]>;
  ff_read_frame_multi(
    context: number,
    packet: number,
    options: { limit: number; copyoutPacket: "ptr" },
  ): Promise<[result: number, packets: Record<number, number[]>]>;
  AVFormatContext_start_time(context: number): number;
  AVFormatContext_start_timehi(context: number): number;

  AVCodecParameters_color_space(codecpar: number): number;
  AVCodecParameters_color_trc(codecpar: number): number;

  ff_init_decoder(
    codecId: number,
    config: { codecpar: number; time_base: [number, number] },
  ): [codec: number, context: number, packet: number, frame: number];
  ff_decode_multi(
    context: number,
    packet: number,
    frame: number,
    packets: number[],
    options: { fin?: boolean; ignoreErrors?: boolean; copyoutFrame: "ptr" },
  ): number[];
  ff_init_filter_graph(
    description: string,
    input: FilterIOSettings,
    output: FilterIOSettings,
  ): [graph: number, source: number, sink: number];
  ff_filter_multi(
    source: number,
    sink: number,
    frame: number,
    frames: number[],
    options: { fin?: boolean; copyoutFrame?: "default" | "video_packed" },
  ): LibAVFrame[];

  av_packet_alloc(): number;
  av_packet_free_js(packet: number): void;
  AVFrame_width(frame: number): number;
  AVFrame_height(frame: number): number;
  AVFrame_format(frame: number): number;
  AVFrame_sample_aspect_ratio_num(frame: number): number;
  AVFrame_sample_aspect_ratio_den(frame: number): number;
  AVFrame_sample_rate(frame: number): number;
  AVFrame_channels(frame: number): number;
  AVFrame_channel_layoutmask(frame: number): number;
  AVFrame_pts_s(frame: number, value: number): void;
  AVFrame_ptshi_s(frame: number, value: number): void;
  AVFrame_best_effort_timestamp(frame: number): number;
  AVFrame_best_effort_timestamphi(frame: number): number;

  avfilter_graph_free_js(graph: number): void;
  ff_error(code: number): string;
}

declare const createLibAV: (options: { wasmurl: string }) => Promise<LibAV>;
export default createLibAV;
