import type { ConversionPlan, LegacyMediaInfo, MediaInfo } from "./types.ts";

// Returns `null` if the video doesn't need to be converted.
// `isPlayable` only tells about the video track, as browsers silently ignore unsupported audio tracks.
export const planConversion = (
  info: MediaInfo | null,
  { isPlayable, canPlayCodec }: { isPlayable: boolean; canPlayCodec: (codec: string) => boolean },
): ConversionPlan | null => {
  if (!info) return isPlayable ? null : { type: "legacy" };
  if (!info.hasVideo) return null;

  const transcodesVideo = !isPlayable && !(info.videoCodec && canPlayCodec(info.videoCodec));
  const transcodesAudio = info.hasAudio && !(info.audioCodec && canPlayCodec(info.audioCodec));
  if (isPlayable && !transcodesAudio) return null;

  if ((transcodesVideo && !info.canDecodeVideo) || (transcodesAudio && !info.canDecodeAudio)) {
    return { type: "legacy" };
  }
  return { type: "standard", transcodesVideo, transcodesAudio };
};

// Converting only the audio is useless, as the video isn't playable without its video track
export const canConvertLegacyMedia = (
  { canDecodeVideo, canDecodeAudio }: Pick<LegacyMediaInfo, "canDecodeVideo" | "canDecodeAudio">,
  { isPlayable }: { isPlayable: boolean },
) => {
  return canDecodeVideo && (canDecodeAudio || !isPlayable);
};
