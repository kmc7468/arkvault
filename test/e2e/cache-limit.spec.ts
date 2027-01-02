import { expect, test } from "@playwright/test";
import { randomUUID } from "crypto";
import { readFile } from "fs/promises";
import { App, BASE_URL, sha256 } from "./support/app.ts";
import { createLargeAsset, createMediaAssets, type Asset } from "./support/assets.ts";

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

// Values of `HTMLMediaElement.readyState`, as DOM globals aren't available in tests
const HAVE_CURRENT_DATA = 2;

let app: App;
let assets: [Asset, Asset, Asset]; // 9 MiB each
let ids: [Uuid, Uuid, Uuid];

const isCached = async (id: Uuid) => Object.keys(await app.readCache(id)).length > 0;

const limitChip = (label: string) => app.page.getByRole("button", { name: label, exact: true });

// Too large to be actually cached
const putFakeCaches = async (count: number, size: number) => {
  const userId = await app.getUserId();
  const rows = Array.from({ length: count }, () => ({
    fileId: randomUUID(),
    variant: "original",
    userId,
    cachedAt: new Date(0),
    lastRetrievedAt: new Date(0),
    size,
    totalSize: size,
    chunkCount: Math.ceil(size / (4 * MIB)),
    isComplete: true,
  }));
  await app.putCacheRows("fileCache", rows);
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  assets = [
    { ...createLargeAsset(), name: "1.zip", mimeType: "application/zip" },
    { ...createLargeAsset(), name: "2.pdf", mimeType: "application/pdf" },
    { ...createLargeAsset(), name: "3.epub", mimeType: "application/epub+zip" },
  ];
});

test.afterAll(async () => {
  await app.close();
});

test("asks before deleting caches because of a lower limit", async () => {
  const { page } = app;
  await page.goto("/settings/storage");
  await expect(limitChip("16 GiB")).toHaveAttribute("aria-pressed", "true"); // By default

  // Nothing to delete
  await limitChip("32 GiB").click();
  await expect(limitChip("32 GiB")).toHaveAttribute("aria-pressed", "true");

  await putFakeCaches(1, 6 * GIB);
  await page.reload();
  await expect(app.text("삭제된 파일")).toBeVisible();

  const title = app.text("용량 제한을 5 GiB로 바꿀까요?");
  await limitChip("5 GiB").click();
  await expect(title).toBeVisible();
  await app.confirm("취소");
  await expect(title).toBeHidden();
  await expect(limitChip("32 GiB")).toHaveAttribute("aria-pressed", "true");
  await expect(app.text("삭제된 파일")).toBeVisible();

  await limitChip("5 GiB").click();
  await app.confirm("바꾸기");
  await expect(app.text("앱에 보관된 파일이 없어요.")).toBeVisible();

  await page.reload();
  await expect(limitChip("5 GiB")).toHaveAttribute("aria-pressed", "true");
});

test("deletes the least recently used cache beyond the limit", async () => {
  const getIds = async () => {
    const fileIds = await app.getFileIds();
    return assets.map(({ mimeType }) => fileIds.get(mimeType)!) as typeof ids;
  };

  await app.setCacheLimit(20 * MIB);
  await app.upload([assets[0], assets[1]]);
  ids = await getIds();
  await app.expectCached(ids[0], assets[0]);
  await app.expectCached(ids[1], assets[1]);

  await app.fetchDecrypted(ids[0]);
  await app.upload([assets[2]]);
  ids = await getIds();

  await expect.poll(() => isCached(ids[1])).toBe(false);
  await app.expectCached(ids[0], assets[0]);
  await app.expectCached(ids[2], assets[2]);
});

test("keeps caches being read, even if they are the least recently used", async () => {
  const { page } = app;
  // Let the service worker know the key, and leave only the first chunk
  await app.requestCaching(assets[0].name);
  await expect(app.text("파일을 앱에 보관했어요.")).toBeVisible();
  await app.clearCache(ids[0]);
  await app.fetchDecrypted(ids[0], "bytes=0-9");
  await app.expectCached(ids[0], assets[0], [0]);

  const { promise: isReleased, resolve: release } = Promise.withResolvers<void>();
  const { promise: isRequested, resolve: notifyRequest } = Promise.withResolvers<void>();
  await app.context.route(`**/api/file/${ids[0]}/download`, async (route) => {
    if (route.request().method() === "GET") {
      notifyRequest();
      await isReleased;
    }
    await route.continue();
  });
  const content = app.fetchDecrypted(ids[0]);
  try {
    await isRequested;
    await app.fetchDecrypted(ids[2]); // Used more recently

    await app.requestCaching(assets[1].name);
    await expect.poll(() => isCached(ids[2])).toBe(false);
    await app.expectCached(ids[0], assets[0], [0]);
    await app.expectCached(ids[1], assets[1]);
  } finally {
    release();
    await app.context.unrouteAll({ behavior: "wait" });
  }

  expect((await content).hash).toBe(sha256(assets[0].buffer));
  await app.expectCached(ids[0], assets[0]);
  await expect(page).toHaveURL(/\/directory$/);
});

test("reads files larger than the limit without caching them", async () => {
  await app.setCacheLimit(5 * MIB);
  await app.page.reload();
  await expect.poll(async () => (await Promise.all(ids.map(isCached))).some(Boolean)).toBe(false);

  await app.requestCaching(assets[0].name);
  await expect(app.text("용량 제한보다 큰 파일은 앱에 보관할 수 없어요.")).toBeVisible();
  await expect(app.transferCount).toBeHidden();

  expect((await app.fetchDecrypted(ids[0])).hash).toBe(sha256(assets[0].buffer));
  expect(await isCached(ids[0])).toBe(false);
});

test("stops caching a directory once the limit is reached", async () => {
  const { page } = app;
  await app.setCacheLimit(20 * MIB);
  await page.locator("button.pointer-events-auto").click(); // Floating button
  await app.text("새 폴더").click();
  await app.field("폴더 이름").fill("묶음");
  await app.text("만들기").click();
  await app.row("묶음").click();
  await page.waitForURL(/\/directory\/[\da-f-]{36}/);
  const directoryId = new URL(page.url()).pathname.split("/").pop();
  await app.db.query("UPDATE file SET parent_id = $1 WHERE id = ANY($2)", [directoryId, ids]);

  await page.goto("/directory");
  await app.requestCaching("묶음");
  await expect(app.text("용량 제한 때문에 1개 파일을 앱에 보관하지 못했어요.")).toBeVisible();
  expect((await Promise.all(ids.map(isCached))).filter(Boolean)).toHaveLength(2);
});

test("doesn't evict files in a directory being cached for each other", async () => {
  const { page } = app;
  for (const cachedId of ids) {
    await page.goto("/directory");
    for (const id of ids) {
      await app.clearCache(id);
    }
    await app.row("묶음").click();
    await app.requestCaching(assets[ids.indexOf(cachedId)]!.name);
    await expect(app.text("파일을 앱에 보관했어요.")).toBeVisible();

    // Finish the second one after the cached one is checked
    let requestCount = 0;
    await app.context.route("**/api/file/*/download", async (route) => {
      if (route.request().method() === "GET" && ++requestCount === 2) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      await route.continue();
    });
    try {
      await page.goto("/directory");
      await app.requestCaching("묶음");
      await expect(app.text("용량 제한 때문에 1개 파일을 앱에 보관하지 못했어요.")).toBeVisible();
      expect((await Promise.all(ids.map(isCached))).filter(Boolean)).toHaveLength(2);
    } finally {
      await app.context.unrouteAll({ behavior: "wait" });
    }
  }
});

test("reads, saves, and uploads files even if the storage is full", async () => {
  const { page } = app;
  const { image, video } = await createMediaAssets(page);
  await app.upload([image, video]);
  const fileIds = await app.getFileIds();
  const imageId = fileIds.get(image.mimeType)!;
  const videoId = fileIds.get(video.mimeType)!;
  await app.expectCached(imageId, image);
  await app.expectCached(videoId, video);
  await app.clearCache(imageId);
  await app.clearCache(videoId);

  const session = await app.context.newCDPSession(page);
  await session.send("Storage.overrideQuotaForOrigin", { origin: BASE_URL, quotaSize: 1 });
  try {
    await app.openFile(image.name);
    await expect(page.locator(`img[src^="/_internal/decrypted-file/${imageId}"]`)).toBeVisible();

    await app.openFile(video.name);
    await expect
      .poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.readyState))
      .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);

    const document = { ...createLargeAsset(), name: "4.doc", mimeType: "application/msword" };
    await app.upload([document]);
    const download = page.waitForEvent("download");
    const documentId = await app.openFile(document.name);
    expect(sha256(await readFile(await (await download).path()))).toBe(sha256(document.buffer));

    for (const id of [imageId, videoId, documentId]) {
      expect(await isCached(id)).toBe(false);
    }
  } finally {
    await session.send("Storage.overrideQuotaForOrigin", { origin: BASE_URL });
  }
});

test("deletes the least recently used cache if the storage is full", async () => {
  const { page } = app;
  await app.setCacheLimit(Infinity);
  await page.goto("/directory");
  await app.row("묶음").click();
  for (const { name } of assets) {
    await app.requestCaching(name);
    await expect(app.text("파일을 앱에 보관했어요.")).toBeVisible();
    await expect(app.text("파일을 앱에 보관했어요.")).toBeHidden(); // Until the next one
  }
  await app.clearCache(ids[2]);
  await app.fetchDecrypted(ids[0]); // Used more recently

  // There is only space for a chunk
  const session = await app.context.newCDPSession(page);
  const { usage } = await session.send("Storage.getUsageAndQuota", { origin: BASE_URL });
  await session.send("Storage.overrideQuotaForOrigin", {
    origin: BASE_URL,
    quotaSize: usage + 5 * MIB,
  });
  try {
    await app.requestCaching(assets[2].name);
    await expect(app.text("파일을 앱에 보관했어요.")).toBeVisible();
    await app.expectCached(ids[2], assets[2]);
    await app.expectCached(ids[0], assets[0]);
    expect(await isCached(ids[1])).toBe(false);
  } finally {
    await session.send("Storage.overrideQuotaForOrigin", { origin: BASE_URL });
  }
});

test("stops deleting caches if the limit is raised in the meantime", async () => {
  const { page } = app;
  await app.setCacheLimit(Infinity);
  await page.goto("/settings/storage");
  await expect(limitChip("무제한")).toHaveAttribute("aria-pressed", "true");
  await putFakeCaches(4000, 8 * MIB);

  await limitChip("5 GiB").click();
  await app.confirm("바꾸기");
  const getCount = async () => (await app.readFileCacheIndexes()).length;
  await expect.poll(getCount).toBeLessThan(4000);
  await limitChip("무제한").click();
  await page.evaluate(() => navigator.locks.request("file-cache-eviction", () => {}));

  expect(await getCount()).toBeGreaterThan((5 * GIB) / (8 * MIB));
});
