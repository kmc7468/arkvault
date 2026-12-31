import { expect, test } from "@playwright/test";
import { rename } from "fs/promises";
import { App } from "./support/app.ts";
import { createLargeAsset, createMediaAssets, loadFixture, type Asset } from "./support/assets.ts";

const DOWNLOAD_API = "**/api/file/*/download";

let app: App;
let image: Asset;
let large: Asset;
let imageId: Uuid;
let largeId: Uuid;

const createDirectory = async (name: string) => {
  await app.page.locator("button.pointer-events-auto").click(); // Floating button
  await app.text("폴더 만들기").click();
  await app.field("폴더 이름").fill(name);
  await app.text("만들기").click();
  await expect(app.row(name)).toBeVisible();
};

const openDirectory = async (name: string) => {
  await app.row(name).click();
  await app.page.waitForURL(/\/directory\/[\da-f-]{36}/);
  return new URL(app.page.url()).pathname.split("/").pop() as Uuid;
};

// Requests by the service worker wait until the returned function is called
const holdDownloads = async () => {
  const { promise, resolve } = Promise.withResolvers<void>();
  const requestedUrls: string[] = [];
  await app.context.route(DOWNLOAD_API, async (route) => {
    if (route.request().method() === "GET") {
      requestedUrls.push(route.request().url());
      await promise;
    }
    await route.continue();
  });
  return {
    requestedUrls,
    release: async () => {
      resolve();
      await app.context.unrouteAll({ behavior: "wait" });
    },
  };
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  ({ image } = await createMediaAssets(app.page));
  large = createLargeAsset();
  await app.upload([image, large]);

  const fileIds = await app.getFileIds();
  imageId = fileIds.get(image.mimeType)!;
  largeId = fileIds.get(large.mimeType)!;
});

test.afterAll(async () => {
  await app.close();
});

test("caches a file without opening or saving it", async () => {
  const { page } = app;
  let isSaved = false;
  page.on("download", () => (isSaved = true));
  await app.expectCached(largeId, large);
  await app.clearCache(largeId);

  await app.requestCaching(large.name);
  await expect(app.text("파일을 앱에 보관했어요.")).toBeVisible();
  await app.expectCached(largeId, large);

  expect(new URL(page.url()).pathname).toBe("/directory");
  expect(isSaved).toBe(false);
  await expect(app.transferCount).toBeHidden();
});

test("queues files to cache, and skips those deleted in the meantime", async () => {
  const { page } = app;
  const texts = ["text/plain", "text/css", "text/csv"].map((mimeType, i) => ({
    name: `${i}.txt`,
    mimeType,
    buffer: Buffer.from(mimeType),
  }));
  await app.upload(texts);
  const fileIds = await app.getFileIds();
  const ids = texts.map(({ mimeType }) => fileIds.get(mimeType)!);
  for (const [i, id] of ids.entries()) {
    await app.expectCached(id, texts[i]!);
    await app.clearCache(id);
  }

  const { requestedUrls, release } = await holdDownloads();
  try {
    for (const { name } of texts) {
      await app.requestCaching(name);
      await expect(app.text("앱에 보관")).toBeHidden();
    }
    await expect.poll(() => requestedUrls.length).toBe(2);
    await app.transferCount.click();
    await page.waitForURL(/\/transfers/);
    await expect(app.text("앱에 보관 3개")).toBeVisible();
    await expect(page.getByText("대기 중", { exact: true })).toHaveCount(1);

    await page.goBack();
    await app.openMenu(texts[2]!.name);
    await app.text("삭제하기").click();
    await app.confirm("삭제");
    await expect(app.row(texts[2]!.name)).toBeHidden();
  } finally {
    await release();
  }

  await app.expectCached(ids[0]!, texts[0]!);
  await app.expectCached(ids[1]!, texts[1]!);
  await expect(app.transferCount).toBeHidden();
  expect(requestedUrls.filter((url) => url.includes(ids[2]!))).toEqual([]);
  expect(await app.readCache(ids[2]!)).toEqual({});
});

test("deletes the cache of a file being cached", async () => {
  const { page } = app;
  await page.goto("/directory");
  await app.requestCaching(large.name); // Let the service worker know the key
  await expect(app.text("파일을 앱에 보관했어요.")).toBeVisible();
  await app.clearCache(largeId);
  await app.fetchDecrypted(largeId, "bytes=0-9");
  await app.expectCached(largeId, large, [0]);

  const { requestedUrls, release } = await holdDownloads();
  try {
    await app.requestCaching(large.name);
    await expect.poll(() => requestedUrls.length).toBe(1);
    await app.openTab("홈");
    await page.getByRole("button", { name: "내 정보" }).click();
    await app.text("기기 저장공간").click();
    await app.row(large.name).locator("[data-action-button]").click();
    await expect(app.text(large.name)).toBeHidden();
    expect(await app.readCache(largeId)).toEqual({});
  } finally {
    await release();
  }

  await page.goBack();
  await page.goBack();
  await app.openTab("파일");
  await expect(app.transferCount).toBeHidden();
  expect(await app.readCache(largeId)).toEqual({});
  expect((await app.readFileCacheIndexes()).map(({ fileId }) => fileId)).not.toContain(largeId);
});

test("deletes a file even if its cache is being written", async () => {
  const { page } = app;
  const writing = { ...createLargeAsset(), name: "writing.zip", mimeType: "application/zip" };
  await app.upload([writing]);
  const id = (await app.getFileIds()).get(writing.mimeType)!;
  await app.expectCached(id, writing);

  // Directories can't be deleted while there is a file being written in them
  await page.evaluate(async (id) => {
    const root = await navigator.storage.getDirectory();
    const files = await (await root.getDirectoryHandle("cache")).getDirectoryHandle("file");
    const directory = await files.getDirectoryHandle(id);
    const handle = await directory.getFileHandle("writing.tmp", { create: true });
    Object.assign(window, { writable: await handle.createWritable() });
  }, id);

  await app.openMenu(writing.name);
  await app.text("삭제하기").click();
  await app.confirm("삭제");
  await expect(app.page.getByRole("dialog")).toHaveCount(0);
  await expect(app.row(writing.name)).toBeHidden();
  await expect(app.text("삭제하지 못했어요.")).toBeHidden();
});

test("reports files which can't be cached", async () => {
  const { page } = app;
  await app.clearCache(largeId);
  const path = await app.getFilePath(largeId);
  await rename(path, `${path}.lost`);
  try {
    await app.requestCaching(large.name);
    await expect(app.text("앱에 보관하지 못했어요.")).toBeVisible();
    await expect(app.transferCount).toBeHidden();
  } finally {
    await rename(`${path}.lost`, path);
  }

  await page.goto("/directory"); // Not blocked by the failed one
  await app.requestCaching(large.name);
  await app.expectCached(largeId, large);
});

test("caches the renditions of videos instead of the originals", async () => {
  const { page } = app;
  const convertible = await loadFixture("xvid.avi", "video/avi");
  await app.upload([convertible]);
  const id = await app.openListedFile(convertible.name);
  await app.text("변환하기").click();
  await expect(page.locator("video")).toHaveAttribute("src", /\/rendition$/);
  await page.goBack();
  await page.waitForURL(/\/directory/);

  const cached = await app.readCache(id, "rendition");
  expect(cached).toHaveProperty("0");
  await app.clearCache(id);
  await app.clearCache(id, "rendition");

  await app.requestCaching(convertible.name);
  await expect.poll(() => app.readCache(id, "rendition")).toEqual(cached);
  expect(await app.readCache(id)).toEqual({});
});

test("caches all files in a directory and its subdirectories", async () => {
  const { page } = app;
  await page.goto("/directory");
  await createDirectory("상위");
  const parentId = await openDirectory("상위");
  await createDirectory("하위");
  const childId = await openDirectory("하위");
  await app.db.query("UPDATE file SET parent_id = $1 WHERE id = $2", [parentId, imageId]);
  await app.db.query("UPDATE file SET parent_id = $1 WHERE id = $2", [childId, largeId]);
  await app.clearCache(imageId);
  await app.clearCache(largeId);

  await page.goto("/directory");
  await expect(app.row(large.name)).toBeHidden();
  await app.requestCaching("상위");
  await expect(app.text("폴더를 앱에 보관했어요.")).toBeVisible();
  await app.expectCached(imageId, image);
  await app.expectCached(largeId, large);
});

test("deletes all cached files at once", async () => {
  const { page } = app;
  await page.goto("/settings/storage");
  await expect(app.text("모두 지우기")).toBeVisible();
  expect((await app.readFileCacheIndexes()).length).toBeGreaterThan(1);

  await app.text("모두 지우기").click();
  await app.confirm("지우기");
  await expect(app.text("앱에 보관된 파일이 없어요.")).toBeVisible();
  expect(await app.readFileCacheIndexes()).toEqual([]);
});
