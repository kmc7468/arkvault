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
let fileIds: Map<string, Uuid>;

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

    await app.openTab("홈");
    await page.getByRole("button", { name: "내 정보" }).click();
    await app.text("기기 저장공간").click();
    await app.openMenu(name);
    await app.text("앱에서 지우기").click();
    await expect(app.text(name)).toBeHidden();
    expect(await app.readCache(id, variant)).toEqual({});

    await page.goBack();
    await page.goBack();
    await app.openTab("파일");
    await viewFile(name, variant);
    await expect.poll(() => app.readCache(id, variant)).toEqual(cached);
  }
});

test("records when the cached thumbnails were updated", async () => {
  const { page } = app;
  const id = fileIds.get(image.mimeType)!;
  const userId = await app.getUserId();
  const readIndex = async () =>
    (await app.readThumbnailCacheIndexes()).find(({ fileId }) => fileId === id);
  const getUpdatedAt = async () => {
    const { rows } = await app.db.query<{ updated_at: Date }>(
      "SELECT updated_at FROM thumbnail WHERE file_id = $1",
      [id],
    );
    return rows[0]!.updated_at;
  };

  // By the upload
  expect(await readIndex()).toEqual({ fileId: id, userId, updatedAt: await getUpdatedAt() });

  await page.goto("/settings/storage");
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await expect.poll(() => app.readThumbnailCacheIndexes()).toEqual([]);

  // As if it was updated by another device
  await app.db.query(
    "UPDATE thumbnail SET updated_at = updated_at + interval '1 day 123 milliseconds' WHERE file_id = $1",
    [id],
  );
  await page.goto("/directory");
  await expect(page.locator(`img[data-thumbnail="${id}"]`)).toBeVisible();
  await expect.poll(readIndex).toEqual({ fileId: id, userId, updatedAt: await getUpdatedAt() });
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

test("deletes caches without an index on startup", async () => {
  const { page } = app;
  const id = fileIds.get(image.mimeType)!;
  await app.fetchDecrypted(id);
  await app.expectCached(id, image);

  const orphanId = crypto.randomUUID();
  await page.evaluate(async (id) => {
    const root = await navigator.storage.getDirectory();
    const files = await (await root.getDirectoryHandle("cache")).getDirectoryHandle("file");
    const directory = await files.getDirectoryHandle(id, { create: true });
    await directory.getFileHandle("0", { create: true });
  }, orphanId);
  expect(await app.readCache(orphanId)).toHaveProperty("0");
  await page.reload();

  await expect.poll(() => app.readCache(orphanId)).toEqual({});
  await app.expectCached(id, image);
});

test("deletes databases and caches keyed by integer IDs, but keeps the keys", async () => {
  const { page } = app;

  // Prevent the app from opening the databases before they are replaced by the old ones
  await page.goto("/favicon.png");
  await page.evaluate(async () => {
    const replaceDatabase = async (
      name: string,
      version: number,
      stores: Record<string, { keyPath: string; index?: string; row: object }>,
    ) => {
      await new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = resolve;
        request.onerror = reject;
      });
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(name, version * 10); // Multiplied by Dexie
        request.onupgradeneeded = () => {
          for (const [store, { keyPath, index, row }] of Object.entries(stores)) {
            const objectStore = request.result.createObjectStore(store, { keyPath });
            if (index) objectStore.createIndex(index, index);
            objectStore.put(row);
          }
        };
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
        request.onerror = reject;
      });
    };

    const entry = { id: 1, parentId: "root", name: "old", isFavorite: false };
    await replaceDatabase("filesystem", 4, {
      directory: { keyPath: "id", index: "parentId", row: entry },
      file: {
        keyPath: "id",
        index: "parentId",
        row: { ...entry, contentType: "image/png", lastModifiedAt: new Date() },
      },
      category: { keyPath: "id", index: "parentId", row: entry },
    });
    await replaceDatabase("cacheIndex", 3, {
      fileCache: { keyPath: "fileId", row: { fileId: 1 } },
      renditionCache: { keyPath: "fileId", row: { fileId: 1 } },
    });

    const root = await navigator.storage.getDirectory();
    const cache = await root.getDirectoryHandle("cache", { create: true });
    for (const variant of ["file", "rendition"]) {
      const directory = await cache.getDirectoryHandle(variant, { create: true });
      await directory.getDirectoryHandle("1", { create: true });
    }
    const thumbnail = await root.getDirectoryHandle("thumbnail", { create: true });
    const thumbnails = await thumbnail.getDirectoryHandle("file", { create: true });
    await thumbnails.getFileHandle("1", { create: true });
  });

  // The keys are still available, or the app would redirect to `/key/generate`
  await page.goto("/directory");
  await expect(app.row(image.name)).toBeVisible();
  await expect(app.text("old")).toBeHidden();

  const findOldData = () =>
    page.evaluate(async () => {
      const databases = (await indexedDB.databases()).map(({ name }) => name!);
      const found = databases.filter((name) => ["filesystem", "cacheIndex"].includes(name));

      const root = await navigator.storage.getDirectory();
      for (const path of ["cache/file", "cache/rendition", "thumbnail"]) {
        let directory = root;
        for (const name of path.split("/")) {
          directory = await directory.getDirectoryHandle(name, { create: true });
        }
        for await (const name of directory.keys()) {
          if (name === "1" || name === "file") found.push(`${path}/${name}`);
        }
      }
      return found;
    });
  await expect.poll(findOldData).toEqual([]);
});
