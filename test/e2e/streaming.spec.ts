import { expect, test } from "@playwright/test";
import { readFile, rename } from "fs/promises";
import { App, sha256 } from "./support/app.ts";
import {
  createLargeAsset,
  createLongVideoAsset,
  createMediaAssets,
  type Asset,
} from "./support/assets.ts";

// Values of `HTMLMediaElement.readyState`, as DOM globals aren't available in tests
const HAVE_METADATA = 1;

let app: App;
let video: Asset;
let large: Asset;
let fileIds: Map<string, Uuid>;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  ({ video } = await createMediaAssets(app.page));
  large = createLargeAsset();
  await app.upload([video, large]);
  fileIds = await app.getFileIds();
});

test.afterAll(async () => {
  await app.close();
});

test("plays a video decrypted by the service worker", async () => {
  await app.openFile(video.name);

  const element = app.page.locator("video");
  await expect(element).toHaveAttribute("src", /^\/_internal\/decrypted-file\/[\da-f-]{36}$/);
  await expect
    .poll(() => element.evaluate((video: HTMLVideoElement) => video.readyState))
    .toBeGreaterThanOrEqual(HAVE_METADATA);
});

test("requests metadata from the page again after the service worker restarts", async () => {
  const id = fileIds.get(video.mimeType)!;
  await app.clearCache(id); // Decrypt from the server

  const cdp = await app.context.newCDPSession(app.page);
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.stopAllWorkers");

  const partial = await app.fetchDecrypted(id, "bytes=0-99");
  expect(partial).toMatchObject({ status: 206, size: 100 });
  const full = await app.fetchDecrypted(id);
  expect(full).toMatchObject({ status: 200, hash: sha256(video.buffer) });
});

test("handles suffix and unsatisfiable ranges in the service worker", async () => {
  const id = fileIds.get(video.mimeType)!;

  const suffix = await app.fetchDecrypted(id, "bytes=-10");
  expect(suffix).toMatchObject({ status: 206, size: 10 });
  expect(suffix.hash).toBe(sha256(video.buffer.subarray(-10)));

  const invalid = await app.fetchDecrypted(id, "bytes=999999999-");
  expect(invalid.status).toBe(416);
});

test("doesn't run scripts of HTML files opened directly", async () => {
  await app.upload([
    {
      name: "page.html",
      mimeType: "text/html",
      buffer: Buffer.from(
        `<p>blocked</p><script>document.querySelector("p").textContent = "executed"</script>`,
      ),
    },
  ]);
  const download = app.page.waitForEvent("download");
  const id = await app.openFile("page.html");
  await (await download).path();

  const page = await app.context.newPage();
  const res = await page.goto(`/_internal/decrypted-file/${id}`);
  expect(res?.headers()).toMatchObject({
    "content-type": "text/html",
    "content-security-policy": "sandbox",
    "x-content-type-options": "nosniff",
  });
  await expect(page.locator("p")).toHaveText("blocked");
  await page.close();
});

test("responds with 206 only to range requests", async () => {
  const id = fileIds.get(video.mimeType)!;
  const result = await app.page.evaluate(async (id) => {
    const full = await fetch(`/api/file/${id}/download`);
    const partial = await fetch(`/api/file/${id}/download`, { headers: { Range: "bytes=0-9" } });
    return {
      full: [full.status, full.headers.get("Content-Range")],
      partial: [partial.status, partial.headers.get("Content-Range")],
    };
  }, id);

  expect(result.full).toEqual([200, null]);
  expect(result.partial[0]).toBe(206);
  expect(result.partial[1]).toMatch(/^bytes 0-9\//);
});

test("saves a large file intact and reports the progress up to its size", async () => {
  const { page } = app;
  await app.clearCache(fileIds.get(large.mimeType)!); // Download from the server
  await page.goto("/directory");
  await page.evaluate(() => {
    const progress: unknown[] = [];
    Object.assign(window, { progress });
    navigator.serviceWorker.addEventListener("message", ({ data }) => {
      if (data.type === "download-progress") progress.push(data);
    });
  });

  const download = page.waitForEvent("download", { timeout: 120_000 });
  await app.row(large.name).click();
  const content = await readFile(await (await download).path());
  expect(sha256(content)).toBe(sha256(large.buffer));

  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { progress: { status: string }[] }).progress.find(
          ({ status }) => status === "completed",
        ),
      ),
    )
    .toMatchObject({ loaded: large.buffer.length, total: large.buffer.length });
});

test("downloads files without leaving the page while uploading", async () => {
  const { page } = app;
  let isDialogOpened = false;
  page.on("dialog", async (dialog) => {
    isDialogOpened = true;
    await dialog.dismiss();
  });
  let continueUpload = () => {};
  const isBlocked = new Promise<void>((resolve) => (continueUpload = resolve));
  await page.route("**/api/upload/*/chunks/*", async (route) => {
    await isBlocked;
    await route.continue();
  });

  try {
    await page.goto("/directory");
    await page
      .locator("input[type=file]")
      .setInputFiles([{ name: "slow.txt", mimeType: "text/plain", buffer: Buffer.from("slow") }]);
    await expect(app.text("진행 중인 업로드")).toBeVisible();

    const download = page.waitForEvent("download", { timeout: 30_000 });
    await app.row(large.name).click();
    expect(sha256(await readFile(await (await download).path()))).toBe(sha256(large.buffer));
    expect(isDialogOpened).toBe(false);
    expect(await app.text("파일을 다운로드하지 못했어요.").count()).toBe(0);

    continueUpload();
    await page.goBack();
    await expect(app.row("slow.txt")).toBeVisible();
    await expect(app.text("진행 중인 업로드")).toBeHidden();
  } finally {
    continueUpload();
    await page.unroute("**/api/upload/*/chunks/*");
  }
});

test("stays in the app when a download fails", async () => {
  const { page } = app;
  await app.upload([{ name: "lost.txt", mimeType: "text/css", buffer: Buffer.from("lost") }]);
  const id = (await app.getFileIds()).get("text/css")!;
  await app.clearCache(id);
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        indexedDB.open("CacheIndex").onsuccess = ({ target }) => {
          const db = (target as IDBOpenDBRequest).result;
          const trx = db.transaction("fileCache", "readwrite");
          trx.objectStore("fileCache").clear();
          trx.oncomplete = resolve;
        };
      }),
  );

  const path = await app.getFilePath(id);
  await rename(path, `${path}.lost`);
  await page.goto("/directory");
  await app.row("lost.txt").click();

  await expect(app.text("파일을 다운로드하지 못했어요.")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/file/${id}`);
});

test("offers to retry instead of converting when the network fails during playback", async () => {
  const { page } = app;
  const long = await createLongVideoAsset(page);
  await app.upload([long]);
  const { rows } = await app.db.query<{ id: Uuid }>(
    `SELECT f.id FROM file f JOIN "user" u ON f.user_id = u.id WHERE u.email = $1
      ORDER BY f.data_encryption_key_version DESC LIMIT 1`,
    [app.email],
  );
  await app.clearCache(rows[0]!.id);
  await page.goto("/directory");
  await app.openListedFile(long.name);
  await expect(page.locator("[data-play-button]")).toBeVisible();

  await app.context.setOffline(true);
  try {
    await page.locator("[data-play-button]").click();
    await expect(app.text("동영상을 불러오지 못했어요.")).toBeVisible();
    await expect(app.text("변환하기")).toBeHidden();
  } finally {
    await app.context.setOffline(false);
  }

  await app.text("다시 시도").click();
  await expect(app.text("동영상을 불러오지 못했어요.")).toBeHidden();
  await expect
    .poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.currentTime))
    .toBeGreaterThan(1);
});

test("offers to retry when a playable video can't be read from the beginning", async () => {
  const { page } = app;
  const id = fileIds.get(video.mimeType)!;
  await app.clearCache(id);
  const path = await app.getFilePath(id);
  await rename(path, `${path}.lost`);
  try {
    await app.openFile(video.name);
    await expect(app.text("동영상을 불러오지 못했어요.")).toBeVisible();
    await expect(app.text("변환하기")).toBeHidden();
  } finally {
    await rename(`${path}.lost`, path);
  }

  await app.text("다시 시도").click();
  await expect
    .poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.readyState))
    .toBeGreaterThanOrEqual(HAVE_METADATA);
});
