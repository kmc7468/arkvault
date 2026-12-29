export interface MediaInfo {
  hasVideo: boolean;
  hasAudio: boolean;
  // Codec strings of the primary tracks, if known
  videoCodec?: string;
  audioCodec?: string;
  canDecodeVideo: boolean;
  canDecodeAudio: boolean;
}

export interface LegacyMediaInfo {
  hasAudio: boolean;
  canDecodeVideo: boolean;
  canDecodeAudio: boolean;
}

export type ConversionPlan =
  | { type: "standard"; transcodesVideo: boolean; transcodesAudio: boolean }
  // Decodes everything in software
  | { type: "legacy" };

// URLs must support range requests
export type MediaSource = Blob | string;

export type TranscoderRequest =
  | { type: "inspect"; source: MediaSource }
  | { type: "inspect-legacy"; source: MediaSource }
  | { type: "convert"; source: MediaSource; plan: ConversionPlan; outputPath: string };

export type TranscoderResponse =
  | { type: "progress"; progress: number }
  | { type: "result"; result: MediaInfo | LegacyMediaInfo | null }
  | { type: "error"; error: Error };
