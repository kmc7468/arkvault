import { expect, test } from "@playwright/test";
import { readFile } from "fs/promises";
import { App, sha256 } from "./support/app.ts";
import { createSilentVideoAsset, loadFixture, type Asset } from "./support/assets.ts";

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
  await app.page.locator("div.sticky button").last().click();
  await app.text("다운로드").click();
  expect(sha256(await readFile(await (await download).path()))).toBe(sha256(buffer));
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

    await expect(app.text("이 기기에서 재생할 수 없는 동영상이에요.")).toBeVisible();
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

test("automatically converts videos with unsupported audio", async () => {
  const asset = await createSilentVideoAsset(app.page);
  await app.upload([asset]);
  const fileId = (await app.getFileIds()).get(asset.mimeType)!;

  // Converted in the background, unless the page is reloaded
  await expect.poll(() => getRenditionCount(fileId)).toBe(1);
  expect(await getRenditionCodecs(fileId)).toEqual({
    video_codec: expect.stringMatching(/^vp09\./), // Copied
    audio_codec: expect.stringMatching(/^(mp4a\.|opus$)/),
  });
  await app.openFile(asset.name);
  await expectRenditionPlayed(fileId);
  await expectOriginalDownloaded(asset);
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
