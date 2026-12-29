import { expect, test } from "@playwright/test";
import { readFile } from "fs/promises";
import { ATRAC3_FORMAT_TAG, replaceAudioCodec, replaceVideoCodec } from "../helpers/avi.ts";
import { App, sha256 } from "./support/app.ts";
import {
  createCameraVideoAsset,
  createMediaAssets,
  createSilentVideoAsset,
  loadFixture,
  type Asset,
} from "./support/assets.ts";

// Values of `HTMLMediaElement.readyState`, as DOM globals aren't available in tests
const HAVE_CURRENT_DATA = 2;

let app: App;

const getRenditionCount = async (fileId: number) => {
  const { rows } = await app.db.query(
    "SELECT count(*)::int AS count FROM video_rendition WHERE file_id = $1",
    [fileId],
  );
  return rows[0].count as number;
};

const getRenditionCodecs = async (fileId: number) => {
  const { rows } = await app.db.query<{ video_codec: string; audio_codec: string | null }>(
    "SELECT video_codec, audio_codec FROM video_rendition WHERE file_id = $1",
    [fileId],
  );
  return rows[0]!;
};

const expectConvertedInBackground = async (fileId: number) => {
  await expect.poll(() => getRenditionCount(fileId)).toBe(1);
  // If the page is reloaded before the cleanup, temporary files are left for the following tests
  await expect.poll(() => app.listUploadCaches()).toEqual([]);
};

const expectRenditionPlayed = async (fileId: number) => {
  const video = app.page.locator("video");
  await expect(video).toHaveAttribute("src", `/_internal/decrypted-file/${fileId}/rendition`);
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState))
    .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);
  return await video.evaluate((element: HTMLVideoElement) => ({
    width: element.videoWidth,
    height: element.videoHeight,
    duration: element.duration,
  }));
};

const expectOriginalDownloaded = async ({ buffer }: Asset) => {
  const download = app.page.waitForEvent("download");
  await app.viewerButton(1).click();
  expect(sha256(await readFile(await (await download).path()))).toBe(sha256(buffer));
};

const expectNotConvertible = async () => {
  await app.viewerMenuButton.click();
  await expect(app.text("썸네일로 설정")).toBeVisible();
  await expect(app.text("재생용으로 변환")).toBeHidden();
};

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
});

test.afterAll(async () => {
  await app.close();
});

for (const { name, mimeType, width, height, hasAudio } of [
  { name: "xvid.avi", mimeType: "video/avi", width: 320, height: 240, hasAudio: true },
  { name: "dvd.vob", mimeType: "", width: 854, height: 480, hasAudio: true },
  { name: "video.flv", mimeType: "", width: 320, height: 240, hasAudio: false },
]) {
  test(`converts ${name} on request while keeping the original`, async () => {
    const asset = await loadFixture(name, mimeType);
    await app.upload([asset]);
    const fileId = await app.openFile(name);

    await expect(app.text("이 디바이스에서 재생할 수 없는 동영상이에요.")).toBeVisible();
    expect(await getRenditionCount(fileId)).toBe(0);
    await app.text("변환하기").click();

    const video = await expectRenditionPlayed(fileId);
    expect(video).toMatchObject({ width, height });
    expect(video.duration).toBeCloseTo(2, 0);
    // Encoders depend on the browser
    expect(await getRenditionCodecs(fileId)).toEqual({
      video_codec: expect.stringMatching(/^(hvc1|hev1|avc1|vp09)\./),
      audio_codec: hasAudio ? expect.stringMatching(/^(mp4a\.|opus$)/) : null,
    });
    await expectOriginalDownloaded(asset);

    await app.page.goto("/directory");
    await expect(app.row(name).locator("img")).toBeVisible();
  });
}

test("offers to convert videos of which only the sound is played", async () => {
  const asset = await createCameraVideoAsset();
  await app.upload([asset]);
  const fileId = await app.openFile(asset.name);

  await expect(app.text("이 디바이스에서 재생할 수 없는 동영상이에요.")).toBeVisible();
  await app.text("변환하기").click();

  expect(await expectRenditionPlayed(fileId)).toMatchObject({ width: 320, height: 240 });
  expect((await getRenditionCodecs(fileId)).audio_codec).toMatch(/^(mp4a\.|opus$)/);
});

test("doesn't offer to convert playable files which only have audio", async () => {
  const asset = await createCameraVideoAsset({ hasVideo: false });
  await app.upload([asset]);
  await app.openFile(asset.name);

  const video = app.page.locator("video");
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState))
    .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);
  await app.page.waitForTimeout(1000); // Until the codecs are checked
  await expect(app.text("이 디바이스에서 재생할 수 없는 동영상이에요.")).toBeHidden();
  await expect(video).toBeVisible();
  await expectNotConvertible();
});

test("doesn't offer to convert playable videos", async () => {
  const { video } = await createMediaAssets(app.page);
  await app.upload([{ ...video, name: "playable.webm" }]);

  await app.openFile("playable.webm");
  await expect(app.page.locator("[data-play-button]")).toBeVisible();
  await app.page.waitForTimeout(1000); // Until the codecs are checked
  await expectNotConvertible();
});

test("automatically converts videos with unsupported audio", async () => {
  const asset = await createSilentVideoAsset(app.page);
  await app.upload([asset]);
  const fileId = (await app.getFileIds()).get(asset.mimeType)!;

  await expectConvertedInBackground(fileId);
  expect(await getRenditionCodecs(fileId)).toEqual({
    video_codec: expect.stringMatching(/^vp09\./), // Copied
    audio_codec: expect.stringMatching(/^(mp4a\.|opus$)/),
  });
  await app.openFile(asset.name);
  await expectRenditionPlayed(fileId);
  await expectOriginalDownloaded(asset);
});

test("offers to convert videos which are played without sound", async () => {
  const asset = { ...(await createSilentVideoAsset(app.page)), name: "silent-old.mkv" };
  const notice = app.text("이 디바이스에서 소리를 재생할 수 없어요.");
  await app.upload([asset]);
  const fileId = await app.openListedFile(asset.name);
  await expectConvertedInBackground(fileId);

  // As if it was uploaded before renditions were supported
  await app.db.query("DELETE FROM video_rendition WHERE file_id = $1", [fileId]);
  await app.openFile(asset.name);
  await expect(app.page.locator("video")).toBeVisible();
  await expect(notice).toBeVisible();
  const video = app.page.locator("video");
  await video.evaluate((element: HTMLVideoElement) => (element.currentTime = 0.5));

  await app.viewerMenuButton.click();
  await app.text("재생용으로 변환").click();
  await expectRenditionPlayed(fileId);
  expect(await video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBe(0.5);
  await expect(notice).toBeHidden();
  await expectNotConvertible();
  expect((await getRenditionCodecs(fileId)).audio_codec).toMatch(/^(mp4a\.|opus$)/);
});

test("warns before converting videos which lose their sound", async () => {
  const { buffer, ...asset } = await loadFixture("xvid.avi", "");
  await app.upload([
    {
      ...asset,
      name: "atrac3.avi",
      buffer: replaceAudioCodec(Buffer.from(buffer), ATRAC3_FORMAT_TAG),
    },
  ]);
  const fileId = await app.openFile("atrac3.avi");

  await expect(app.page.getByText("소리는 나오지 않아요.")).toBeVisible();
  await app.text("변환하기").click();

  await expectRenditionPlayed(fileId);
  expect((await getRenditionCodecs(fileId)).audio_codec).toBeNull();
});

test("doesn't offer to convert videos which can't be decoded", async () => {
  const { buffer, ...asset } = await loadFixture("xvid.avi", "");
  await app.upload([
    { ...asset, name: "unknown.avi", buffer: replaceVideoCodec(Buffer.from(buffer), "ZZZZ") },
  ]);
  await app.openFile("unknown.avi");

  await expect(app.text("이 디바이스에서 재생할 수 없는 동영상이에요.")).toBeVisible();
  await expect(app.page.getByText("변환할 수 없는 형식이에요.")).toBeVisible();
  await expect(app.text("변환하기")).toBeHidden();
  await expect(app.page.locator("[data-viewer-header] button")).toHaveCount(1); // Without a menu
  await expect(app.viewerButton(1)).toBeVisible();
});

test("doesn't offer to convert videos whose audio can't be decoded", async () => {
  const { buffer, ...asset } = await createSilentVideoAsset(app.page);
  const unknown = Buffer.from(buffer);
  unknown.write("A_ZZZ", unknown.indexOf("A_AC3"), "latin1");
  await app.upload([{ ...asset, name: "unknown-audio.mkv", buffer: unknown }]);
  await app.openFile("unknown-audio.mkv");

  await expect(app.text("이 디바이스에서 소리를 재생할 수 없어요.")).toBeVisible();
  await expect(app.page.getByText("변환할 수 없는 형식이에요.")).toBeVisible();
  await expect(app.text("변환하기")).toBeHidden();
  await expect(app.page.locator("video")).toBeVisible();
});

test("cancels a conversion without leaving temporary files", async () => {
  const { buffer, ...asset } = await loadFixture("dvd.vob", "");
  const name = "long.vob";
  await app.upload([{ ...asset, name, buffer: Buffer.concat(Array(60).fill(buffer)) }]);
  const fileId = await app.openFile(name);

  await app.text("변환하기").click();
  await expect(app.text("재생용으로 변환하는 중")).toBeVisible();
  await expect(app.text("변환하기")).toBeHidden();
  await app.text("취소").click();

  await expect(app.text("재생용으로 변환하는 중")).toBeHidden();
  await expect(app.text("변환하기")).toBeVisible();
  await expect(app.text("동영상을 변환하지 못했어요.")).toBeHidden();
  await expect.poll(() => app.listUploadCaches()).toEqual([]);
  expect(await getRenditionCount(fileId)).toBe(0);
});

test("doesn't convert again if there is already a rendition", async () => {
  const { buffer, ...asset } = await loadFixture("xvid.avi", "video/avi");
  const name = "converted.avi";
  await app.upload([{ ...asset, name, buffer: Buffer.concat([buffer, Buffer.alloc(1)]) }]);
  const fileId = await app.openFile(name);
  await app.text("변환하기").click();
  await expectRenditionPlayed(fileId);

  await app.page.route(/file\.rendition/, (route) => route.abort());
  await app.openFile(name);
  await expect(app.text("변환하기")).toBeVisible();
  await app.page.unroute(/file\.rendition/);
  let isUploadStarted = false;
  await app.page.route(/startVideoRenditionUpload/, (route) => {
    isUploadStarted = true;
    return route.continue();
  });
  await app.text("변환하기").click();

  await expectRenditionPlayed(fileId);
  await app.page.unroute(/startVideoRenditionUpload/);
  expect(isUploadStarted).toBe(false);
});

test("cancels the conversion when the file is deleted", async () => {
  const { buffer, ...asset } = await loadFixture("dvd.vob", "");
  const name = "deleted.vob";
  await app.upload([{ ...asset, name, buffer: Buffer.concat(Array(90).fill(buffer)) }]);
  await app.openFile(name);
  await app.text("변환하기").click();
  await expect(app.text("재생용으로 변환하는 중")).toBeVisible();

  await app.page.goBack(); // Conversions stop if the page is reloaded
  await app.openMenu(name);
  await app.text("삭제하기").click();
  await app.text("삭제할게요").click();

  await expect(app.row(name)).toBeHidden();
  await expect.poll(() => app.listUploadCaches()).toEqual([]);
  // Checked only once, as toasts disappear by themselves
  await app.page.waitForTimeout(500);
  expect(await app.text("동영상을 변환하지 못했어요.").count()).toBe(0);
});

test("deletes the rendition with the file", async () => {
  const asset = await loadFixture("mjpeg.avi", "video/x-msvideo");
  await app.upload([asset]);
  const fileId = await app.openFile(asset.name);
  await app.text("변환하기").click();
  await expectRenditionPlayed(fileId);

  await app.page.goto("/directory");
  await app.openMenu(asset.name);
  await app.text("삭제하기").click();
  await app.text("삭제할게요").click();
  await expect(app.row(asset.name)).toBeHidden();
  expect(await getRenditionCount(fileId)).toBe(0);
});
