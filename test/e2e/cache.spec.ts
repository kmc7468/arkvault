import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "fs/promises";
import { App, CHUNK_SIZE, sha256 } from "./support/app.ts";
import { createLargeAsset, createMediaAssets, loadFixture, type Asset } from "./support/assets.ts";

// Values of `HTMLMediaElement.readyState`, as DOM globals aren't available in tests
const HAVE_CURRENT_DATA = 2;

let app: App;
let image: Asset;
let video: Asset;
let large: Asset;
let fileIds: Map<string, number>;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  ({ image, video } = await createMediaAssets(app.page));
  large = createLargeAsset();
});

test.afterAll(async () => {
  await app.close();
});

test("caches uploaded files in chunks without leaving temporary directories", async () => {
  await app.upload([image, video, large]);
  fileIds = await app.getFileIds();

  for (const asset of [image, video, large]) {
    await app.expectCached(fileIds.get(asset.mimeType)!, asset);
  }
  expect(await app.listUploadCaches()).toEqual([]);
});

test("caches only the requested chunks and then combines the cache with the server", async () => {
  const id = fileIds.get(large.mimeType)!;
  // Opening the file lets the service worker know its key, and saves it
  const download = app.page.waitForEvent("download");
  await app.openFile(large.name);
  await (await download).path();
  await app.expectCached(id, large);
  await app.clearCache(id);

  const start = CHUNK_SIZE + 10;
  const partial = await app.fetchDecrypted(id, `bytes=${start}-${start + 10}`);
  expect(partial).toMatchObject({
    status: 206,
    hash: sha256(large.buffer.subarray(start, start + 11)),
  });
  await app.expectCached(id, large, [1]);

  // Chunk 1 is read from the cache, and chunks 0 and 2 from the server
  const full = await app.fetchDecrypted(id);
  expect(full).toMatchObject({ status: 200, hash: sha256(large.buffer) });
  await app.expectCached(id, large);
});

test("replays cached videos from the cache instead of the server", async () => {
  const id = fileIds.get(video.mimeType)!;
  await app.clearCache(id);

  await app.page.goto(`/file/${id}`);
  const element = app.page.locator("video");
  await expect
    .poll(() => element.evaluate((video: HTMLVideoElement) => video.readyState))
    .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);
  await app.expectCached(id, video);

  // Corrupt the content on the server, so that only the cache can be decrypted
  const path = await app.getFilePath(id);
  const original = await readFile(path);
  await writeFile(path, Buffer.alloc(original.length));
  try {
    await app.page.goto("/directory");
    await app.page.goto(`/file/${id}`);
    await expect
      .poll(() => element.evaluate((video: HTMLVideoElement) => video.readyState))
      .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);
    expect((await app.fetchDecrypted(id)).hash).toBe(sha256(video.buffer));
  } finally {
    await writeFile(path, original);
  }
});

test("caches files again after their caches are deleted without a reload", async () => {
  const { page } = app;
  const convertible = await loadFixture("xvid.avi", "video/avi");
  await app.upload([convertible]);
  await app.openListedFile(convertible.name);
  await app.text("변환하기").click();
  await expect(page.locator("video")).toHaveAttribute("src", /\/rendition$/);
  await page.goBack();

  const viewFile = async (name: string, variant: "file" | "rendition") => {
    const id = await app.openListedFile(name);
    if (variant === "rendition") {
      await expect
        .poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.readyState))
        .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);
    } else {
      await expect(page.locator(`img[src^="/_internal/decrypted-file/${id}"]`)).toBeVisible();
    }
    await page.goBack();
    await page.waitForURL(/\/directory/);
    return id;
  };

  for (const { name, variant } of [
    { name: image.name, variant: "file" },
    { name: convertible.name, variant: "rendition" },
  ] as const) {
    const id = await viewFile(name, variant);
    const cached = await app.readCache(id, variant);
    expect(cached).toHaveProperty("0");

    await app.text("전체").click();
    await app.text("캐시").click();
    await page.locator("div.h-14", { hasText: name }).locator("button").click();
    await expect(app.text(name)).toBeHidden();
    expect(await app.readCache(id, variant)).toEqual({});

    await page.goBack();
    await app.text("파일").click();
    await viewFile(name, variant);
    await expect.poll(() => app.readCache(id, variant)).toEqual(cached);
  }
});

test("deletes legacy caches and stale upload directories on startup", async () => {
  const { page } = app;
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const cache = await root.getDirectoryHandle("cache", { create: true });
    const writable = await (await cache.getFileHandle("999999", { create: true })).createWritable();
    await writable.write("plaintext");
    await writable.close();

    // A stale one, and one which might be in progress in another tab
    const upload = await cache.getDirectoryHandle("upload", { create: true });
    await upload.getDirectoryHandle("1000-stale", { create: true });
    await upload.getDirectoryHandle(`${Date.now()}-fresh`, { create: true });
  });
  await page.reload();

  await expect
    .poll(() =>
      page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const cache = await root.getDirectoryHandle("cache");
        return await cache.getFileHandle("999999").then(
          () => true,
          () => false,
        );
      }),
    )
    .toBe(false);
  await expect.poll(() => app.listUploadCaches()).toEqual([expect.stringMatching(/-fresh$/)]);
});
