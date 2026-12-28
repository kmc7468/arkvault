import { expect, test } from "@playwright/test";
import { readFile } from "fs/promises";
import { App, sha256 } from "./support/app.ts";
import { createLargeAsset, createMediaAssets, type Asset } from "./support/assets.ts";

// Values of `HTMLMediaElement.readyState`, as DOM globals aren't available in tests
const HAVE_METADATA = 1;

let app: App;
let video: Asset;
let large: Asset;
let fileIds: Map<string, number>;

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
  await expect(element).toHaveAttribute("src", /^\/_internal\/decrypted-file\/\d+$/);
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
