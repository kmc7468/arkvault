import { openAsBlob } from "fs";
import { fileURLToPath } from "url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBlobSource } from "#lib/client/media/transcoding/byte-source.ts";
import {
  LEGACY_AUDIO_CHANNELS,
  LEGACY_AUDIO_SAMPLE_RATE,
  getColorSpace,
  inspectLegacyMedia,
  openLegacyMedia,
  type DecodedVideoFrame,
} from "#lib/client/media/transcoding/legacy-decoder.ts";
import { ATRAC3_FORMAT_TAG, replaceAudioCodec, replaceVideoCodec } from "../helpers/avi.ts";
import { addAudioTracks } from "../helpers/vob.ts";

const wasmPath = fileURLToPath(new URL("../../vendor/libav/libav.wasm", import.meta.url));

const decodeAll = async (blob: Blob) => {
  const video: DecodedVideoFrame[] = [];
  let audioDuration = 0;
  let maxAmplitude = 0;
  const { decode } = await openLegacyMedia(createBlobSource(blob), wasmPath);
  for await (const frame of decode()) {
    if (frame.type === "video") {
      video.push(frame);
    } else {
      audioDuration += frame.data.length / LEGACY_AUDIO_CHANNELS / LEGACY_AUDIO_SAMPLE_RATE;
      maxAmplitude = frame.data.reduce(
        (max, value) => Math.max(max, Math.abs(value)),
        maxAmplitude,
      );
    }
  }
  return { video, audioDuration, maxAmplitude };
};

const openFixture = (name: string) =>
  openAsBlob(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)));

// The memory of WebAssembly never shrinks, so its size tells the peak usage
const trackWasmMemory = () => {
  const memories: WebAssembly.Memory[] = [];
  const instantiate = WebAssembly.instantiate as (
    ...args: unknown[]
  ) => Promise<WebAssembly.WebAssemblyInstantiatedSource>;
  vi.spyOn(WebAssembly, "instantiate").mockImplementation((async (...args: unknown[]) => {
    const source = await instantiate(...args);
    memories.push(
      ...Object.values(source.instance.exports).filter(
        (value) => value instanceof WebAssembly.Memory,
      ),
    );
    return source;
  }) as unknown as typeof WebAssembly.instantiate);
  return () => {
    expect(memories).toHaveLength(1);
    return memories[0]!.buffer.byteLength;
  };
};

afterEach(() => {
  vi.restoreAllMocks();
});

// Every fixture is 2 seconds long at 25 fps, with a 440 Hz tone of amplitude 0.3
describe("openLegacyMedia", () => {
  it.each([
    { name: "xvid.avi", width: 320, height: 240, hasAudio: true },
    { name: "mjpeg.avi", width: 320, height: 240, hasAudio: true },
    { name: "dvd.vob", width: 854, height: 480, hasAudio: true }, // 720x480 of 16:9
    { name: "video.wmv", width: 320, height: 240, hasAudio: true },
    { name: "video.flv", width: 320, height: 240, hasAudio: false },
  ])("decodes $name", async ({ name, width, height, hasAudio }) => {
    const { video, audioDuration, maxAmplitude } = await decodeAll(await openFixture(name));

    expect(video.length).toBeGreaterThanOrEqual(48);
    expect(video.length).toBeLessThanOrEqual(50);
    expect(video.every((frame) => frame.width === width && frame.height === height)).toBe(true);
    expect(video[0]!.data).toHaveLength((width * height * 3) / 2);
    expect(video[0]!.timestamp).toBeLessThan(0.1);
    expect(video.at(-1)!.timestamp).toBeCloseTo(1.96, 0);
    video.slice(1).forEach(({ timestamp }, i) => {
      expect(timestamp - video[i]!.timestamp).toBeCloseTo(0.04, 1);
    });

    if (hasAudio) {
      expect(audioDuration).toBeCloseTo(2, 0);
      expect(maxAmplitude).toBeGreaterThan(0.2);
      expect(maxAmplitude).toBeLessThan(0.5);
    } else {
      expect(audioDuration).toBe(0);
    }
  });

  it("deinterlaces interlaced videos", async () => {
    const { video } = await decodeAll(await openFixture("dvd.vob"));

    // Moving edges are combed unless deinterlaced
    const { data, width, height } = video[20]!;
    let combed = 0;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 0; x < width; x++) {
        const [above, current, below] = [-1, 0, 1].map((dy) => data[(y + dy) * width + x]!);
        if (Math.abs(above! - below!) < 20 && Math.abs(current! - above!) > 60) combed++;
      }
    }
    expect(combed).toBeLessThan(100);
  });

  it("continues after the timestamps restart in the middle", async () => {
    const fixture = await openFixture("dvd.vob");

    const { video, audioDuration } = await decodeAll(new Blob([fixture, fixture, fixture]));

    expect(video.length).toBeGreaterThan(135);
    expect(video.at(-1)!.timestamp).toBeGreaterThan(5.5);
    expect(video.at(-1)!.timestamp).toBeLessThan(6.5);
    expect(audioDuration).toBeGreaterThan(5.5);
  });

  it("doesn't keep the packets of unused tracks in memory", async () => {
    const fixture = Buffer.from(await (await openFixture("dvd.vob")).arrayBuffer());
    const blob = new Blob(Array(3).fill(addAudioTracks(fixture, 200)));
    expect(blob.size).toBeGreaterThan(100 * 1024 * 1024);

    const getMemorySize = trackWasmMemory();
    const { video } = await decodeAll(blob);

    expect(video.length).toBeGreaterThan(135);
    expect(getMemorySize()).toBeLessThan(80 * 1024 * 1024);
  });

  it("skips corrupted parts", async () => {
    const fixture = new Uint8Array(await (await openFixture("xvid.avi")).arrayBuffer());
    fixture.fill(0xff, 60_000, 70_000);

    const { video } = await decodeAll(new Blob([fixture]));

    expect(video.length).toBeGreaterThan(25);
  });

  it("rejects files which aren't videos", async () => {
    await expect(decodeAll(new Blob([new Uint8Array(100_000)]))).rejects.toThrow();
  });

  it("rejects if reading the file fails", async () => {
    const source = {
      size: 100_000,
      read: () => Promise.reject(new Error("Failed to read")),
    };

    await expect(openLegacyMedia(source, wasmPath)).rejects.toThrow();
  });
});

// The numbers are of ITU-T H.273
describe("getColorSpace", () => {
  it.each([
    { name: "PQ", transfer: 16, expected: "pq" },
    { name: "HLG", transfer: 18, expected: "hlg" },
    { name: "SDR", transfer: 14, expected: "bt709" },
  ])("keeps BT.2020 of $name videos", ({ transfer, expected }) => {
    expect(getColorSpace(9, transfer, 2160)).toEqual({
      matrix: "bt2020-ncl",
      primaries: "bt2020",
      transfer: expected,
    });
  });

  it.each([
    { matrix: 1, height: 480, expected: "bt709" },
    { matrix: 6, height: 1080, expected: "smpte170m" },
    // Unspecified
    { matrix: 2, height: 1080, expected: "bt709" },
    { matrix: 2, height: 480, expected: "smpte170m" },
  ])("returns $expected (matrix: $matrix, height: $height)", ({ matrix, height, expected }) => {
    expect(getColorSpace(matrix, 2, height)).toEqual({
      matrix: expected,
      primaries: expected,
      transfer: expected,
    });
  });
});

describe("inspectLegacyMedia", () => {
  const readFixture = async () => Buffer.from(await (await openFixture("xvid.avi")).arrayBuffer());
  const inspect = (buffer: Buffer<ArrayBuffer>) =>
    inspectLegacyMedia(createBlobSource(new Blob([buffer])), wasmPath);

  it("finds the decoders of both tracks", async () => {
    expect(await inspect(await readFixture())).toEqual({
      hasAudio: true,
      canDecodeVideo: true,
      canDecodeAudio: true,
    });
  });

  it("reports unknown video codecs", async () => {
    expect(await inspect(replaceVideoCodec(await readFixture(), "ZZZZ"))).toEqual({
      hasAudio: true,
      canDecodeVideo: false,
      canDecodeAudio: true,
    });
  });

  it("reports unknown audio codecs", async () => {
    const fixture = replaceAudioCodec(await readFixture(), ATRAC3_FORMAT_TAG);

    expect(await inspect(fixture)).toEqual({
      hasAudio: true,
      canDecodeVideo: true,
      canDecodeAudio: false,
    });
  });

  it("tells videos without audio from those with unknown audio codecs", async () => {
    const fixture = Buffer.from(await (await openFixture("video.flv")).arrayBuffer());

    expect(await inspect(fixture)).toEqual({
      hasAudio: false,
      canDecodeVideo: true,
      canDecodeAudio: false,
    });
  });

  it("reports unknown containers", async () => {
    expect(await inspect(Buffer.alloc(100_000))).toEqual({
      hasAudio: false,
      canDecodeVideo: false,
      canDecodeAudio: false,
    });
  });

  it("rejects if reading the file fails", async () => {
    const error = new Error("Failed to read");
    const source = { size: 100_000, read: () => Promise.reject(error) };

    await expect(inspectLegacyMedia(source, wasmPath)).rejects.toBe(error);
  });
});
