import { describe, expect, it } from "vitest";
import { canConvertLegacyMedia, planConversion } from "#lib/client/media/transcoding/plan.ts";
import type { MediaInfo } from "#lib/client/media/transcoding/types.ts";

const info: MediaInfo = {
  hasVideo: true,
  hasAudio: true,
  videoCodec: "avc1.640028",
  audioCodec: "mp4a.40.2",
  canDecodeVideo: true,
  canDecodeAudio: true,
};

const plan = (changes: Partial<MediaInfo> | null, isPlayable = false) =>
  planConversion(changes && { ...info, ...changes }, {
    isPlayable,
    canPlayCodec: (codec) => /^(avc1|mp4a)/.test(codec),
  });

describe("planConversion", () => {
  it("skips playable videos", () => {
    expect(plan({}, true)).toBeNull();
    expect(plan({ hasAudio: false, audioCodec: undefined }, true)).toBeNull();
    expect(plan(null, true)).toBeNull();
  });

  it("skips files without a video track", () => {
    expect(plan({ hasVideo: false })).toBeNull();
  });

  it("copies the tracks if only the container isn't supported", () => {
    expect(plan({})).toEqual({
      type: "standard",
      transcodesVideo: false,
      transcodesAudio: false,
    });
  });

  it("transcodes only the audio of videos which would be played without sound", () => {
    expect(plan({ audioCodec: "ac-3" }, true)).toEqual({
      type: "standard",
      transcodesVideo: false,
      transcodesAudio: true,
    });
  });

  it("transcodes unsupported videos", () => {
    expect(plan({ videoCodec: "ap4h" })).toEqual({
      type: "standard",
      transcodesVideo: true,
      transcodesAudio: false,
    });
  });

  it("decodes videos in software if neither Mediabunny nor the browser supports them", () => {
    expect(plan(null)).toEqual({ type: "legacy" });
    expect(plan({ videoCodec: undefined, canDecodeVideo: false })).toEqual({ type: "legacy" });
    expect(plan({ audioCodec: undefined, canDecodeAudio: false })).toEqual({ type: "legacy" });
  });
});

describe("canConvertLegacyMedia", () => {
  it.each([
    { isPlayable: false, canDecodeVideo: true, canDecodeAudio: true, expected: true },
    // Watchable, although without sound
    { isPlayable: false, canDecodeVideo: true, canDecodeAudio: false, expected: true },
    { isPlayable: false, canDecodeVideo: false, canDecodeAudio: true, expected: false },
    { isPlayable: false, canDecodeVideo: false, canDecodeAudio: false, expected: false },
    { isPlayable: true, canDecodeVideo: true, canDecodeAudio: true, expected: true },
    // Already watchable without sound
    { isPlayable: true, canDecodeVideo: true, canDecodeAudio: false, expected: false },
    { isPlayable: true, canDecodeVideo: false, canDecodeAudio: true, expected: false },
  ])(
    "returns $expected (playable: $isPlayable, video: $canDecodeVideo, audio: $canDecodeAudio)",
    ({ isPlayable, expected, ...info }) => {
      expect(canConvertLegacyMedia(info, { isPlayable })).toBe(expected);
    },
  );
});
