import type { Page } from "@playwright/test";
import { randomBytes } from "crypto";
import { readFile } from "fs/promises";

export interface Asset {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

// Generates a 640x480 PNG image and a short WebM video in the browser
export const createMediaAssets = async (page: Page) => {
  const { png, webm } = await page.evaluate(async () => {
    const toBase64 = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer()).toBase64();

    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d")!;
    const draw = (frame: number) => {
      context.fillStyle = `hsl(${(frame * 50) % 360}, 80%, 50%)`;
      context.fillRect(0, 0, 640, 480);
      context.fillStyle = "white";
      context.font = "64px sans-serif";
      context.fillText(`ArkVault ${frame}`, 40, 240);
    };

    draw(0);
    const png = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!)));

    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    recorder.start();
    for (let frame = 0; frame < 30; frame++) {
      draw(frame);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    recorder.stop();
    await new Promise((resolve) => (recorder.onstop = resolve));

    return { png: await toBase64(png), webm: await toBase64(new Blob(chunks)) };
  });

  return {
    image: { name: "image.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") },
    video: { name: "video.webm", mimeType: "video/webm", buffer: Buffer.from(webm, "base64") },
  } satisfies Record<string, Asset>;
};

// Spans three chunks, the last of which is partial
export const createLargeAsset = (): Asset => ({
  name: "large.bin",
  mimeType: "application/octet-stream",
  buffer: randomBytes(9 * 1024 * 1024 + 123),
});

export const loadFixture = async (name: string, mimeType: string): Promise<Asset> => ({
  name,
  mimeType,
  buffer: await readFile(new URL(`../../fixtures/${name}`, import.meta.url)),
});

const readBundle = (path: string) =>
  readFile(new URL(`../../../node_modules/${path}`, import.meta.url), "utf8");

// Generates a video whose AC-3 audio track isn't supported by browsers
export const createSilentVideoAsset = async (page: Page): Promise<Asset> => {
  const bundles = {
    mediabunny: await readBundle("mediabunny/dist/bundles/mediabunny.mjs"),
    ac3: await readBundle("@mediabunny/ac3/dist/bundles/mediabunny-ac3.mjs"),
  };
  const mkv = await page.evaluate(async ({ mediabunny, ac3 }) => {
    const toUrl = (code: string) =>
      URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const mediabunnyUrl = toUrl(mediabunny);
    const { registerAc3Encoder } = await import(
      toUrl(ac3.replaceAll(/from\s*["']mediabunny["']/g, `from "${mediabunnyUrl}"`))
    );
    const {
      AudioSample,
      AudioSampleSource,
      BufferTarget,
      MkvOutputFormat,
      Output,
      Quality,
      VideoSample,
      VideoSampleSource,
    } = await import(mediabunnyUrl);
    registerAc3Encoder();

    const output = new Output({ format: new MkvOutputFormat(), target: new BufferTarget() });
    const quality = new Quality("medium");
    const videoSource = new VideoSampleSource({ codec: "vp9", quality });
    const audioSource = new AudioSampleSource({ codec: "ac3", quality });
    output.addVideoTrack(videoSource);
    output.addAudioTrack(audioSource);
    await output.start();

    const canvas = new OffscreenCanvas(320, 240);
    const context = canvas.getContext("2d")!;
    for (let frame = 0; frame < 30; frame++) {
      context.fillStyle = `hsl(${frame * 12}, 80%, 50%)`;
      context.fillRect(0, 0, 320, 240);
      await videoSource.add(new VideoSample(canvas, { timestamp: frame / 30, duration: 1 / 30 }));
    }
    const data = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 20) * 0.3);
    await audioSource.add(
      new AudioSample({
        data,
        format: "f32",
        numberOfChannels: 1,
        sampleRate: 48000,
        timestamp: 0,
      }),
    );
    await output.finalize();
    return new Uint8Array(output.target.buffer).toBase64();
  }, bundles);
  return { name: "silent.mkv", mimeType: "video/x-matroska", buffer: Buffer.from(mkv, "base64") };
};
