import { expect, test } from "@playwright/test";
import { App } from "./support/app.ts";
import { createLargeAsset, createMediaAssets, type Asset } from "./support/assets.ts";

let app: App;
let image: Asset;
let video: Asset;
let large: Asset;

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

test("creates a directory", async () => {
  await app.page.goto("/directory");
  await app.page.locator("button.pointer-events-auto").click(); // Floating button
  await app.text("폴더 만들기").click();
  await app.field("폴더 이름").fill("문서");
  await app.text("만들기").click();

  await expect(app.row("문서")).toBeVisible();
});

test("lists uploaded files with their thumbnails", async () => {
  await app.upload([image, video, large]);

  await app.page.reload();
  for (const { name } of [image, video, large]) {
    await expect(app.row(name)).toBeVisible();
  }
  await expect(app.row(image.name).locator("img")).toBeVisible();
  await expect(app.row(video.name).locator("img")).toBeVisible();
});

test("displays an image decrypted by the service worker", async () => {
  await app.openFile(image.name);

  const img = app.page.locator(`img[alt="${image.name}"]`);
  await expect(img).toHaveAttribute("src", /^\/_internal\/decrypted-file\/\d+$/);
  await expect
    .poll(() => img.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(640);
});

test("renames a directory", async () => {
  await app.page.goto("/directory");
  await app.openMenu("문서");
  await app.text("이름 바꾸기").click();
  await app.field("이름").fill("보관함");
  await app.page.getByRole("button", { name: "바꾸기", exact: true }).click();

  await expect(app.row("보관함")).toBeVisible();
});

test("adds a favorite and removes it from the favorites page", async () => {
  await app.page.goto("/directory");
  await app.openMenu(image.name);
  await app.text("즐겨찾기에 추가하기").click();
  await expect(app.text("즐겨찾기에 추가하기")).toBeHidden(); // The menu closes on success

  await app.page.goto("/favorites");
  await expect(app.row(image.name)).toBeVisible();
  await app.row(image.name).locator("[data-action-button]").click();
  await expect(app.row(image.name)).toBeHidden();

  await app.page.goto("/directory");
  await app.openMenu(image.name);
  await expect(app.text("즐겨찾기에 추가하기")).toBeVisible();
});

test("toggles a favorite from the menu of the file page", async () => {
  await app.openFile(video.name);
  const menuButton = app.page.locator("div.sticky button").last();

  await menuButton.click();
  await app.text("즐겨찾기").click();
  await menuButton.click();
  await expect(app.text("즐겨찾기 해제")).toBeVisible();
});

test("creates, fills, empties, renames, and deletes a category", async () => {
  const { page } = app;
  await page.goto("/category");
  await app.text("카테고리 추가하기").click();
  await app.field("카테고리 이름").fill("여행");
  await app.text("만들기").click();
  await expect(app.row("여행")).toBeVisible();

  await app.openFile(image.name);
  await app.text("카테고리에 추가하기").click();
  await app.row("여행").click();
  await app.text("여행 카테고리에 추가하기").click();
  await expect(app.row("여행")).toBeVisible();

  await page.goto("/category");
  await app.row("여행").click();
  await page.waitForURL(/\/category\/\d+/);
  await expect(app.row(image.name)).toBeVisible();
  await app.row(image.name).locator("[data-action-button]").click();
  await expect(app.row(image.name)).toBeHidden();

  await page.goto("/category");
  await app.openMenu("여행");
  await app.text("이름 바꾸기").click();
  await app.field("이름").fill("여행 기록");
  await page.getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(app.row("여행 기록")).toBeVisible();

  await app.openMenu("여행 기록");
  await app.text("삭제하기").click();
  await app.text("삭제할게요").click();
  await expect(app.row("여행 기록")).toBeHidden();
});

test("searches by name", async () => {
  await app.page.goto("/search");
  await app.page.locator("input").first().fill("video");

  await expect(app.row(video.name)).toBeVisible();
  await expect(app.row(image.name)).toBeHidden();
});

test("displays images and videos in the gallery", async () => {
  await app.page.goto("/gallery");

  await expect(app.page.locator(`img[alt="${image.name}"]`)).toBeVisible();
  await expect(app.page.locator(`img[alt="${video.name}"]`)).toBeVisible();
});

test("regenerates missing thumbnails", async () => {
  const { rowCount } = await app.db.query(
    `DELETE FROM thumbnail WHERE file_id IN (
      SELECT f.id FROM file f JOIN "user" u ON f.user_id = u.id WHERE u.email = $1
    )`,
    [app.email],
  );
  expect(rowCount).toBe(2);

  await app.page.goto("/settings/thumbnail");
  await expect(app.row(image.name)).toBeVisible();
  await expect(app.row(video.name)).toBeVisible();
  await app.text("모두 썸네일 생성하기").click();
  await expect(app.text("썸네일이 누락된 파일")).toBeHidden({ timeout: 60_000 });

  const { rows } = await app.db.query(
    `SELECT count(*)::int AS count FROM thumbnail t
      JOIN file f ON t.file_id = f.id JOIN "user" u ON f.user_id = u.id WHERE u.email = $1`,
    [app.email],
  );
  expect(rows[0].count).toBe(2);
});

test("deletes a file", async () => {
  await app.page.goto("/directory");
  await app.openMenu(large.name);
  await app.text("삭제하기").click();
  await app.text("삭제할게요").click();
  await expect(app.row(large.name)).toBeHidden();

  await app.page.reload();
  await expect(app.row(image.name)).toBeVisible();
  await expect(app.row(large.name)).toBeHidden();
});

test("deletes a directory", async () => {
  await app.page.goto("/directory");
  await app.openMenu("보관함");
  await app.text("삭제하기").click();
  await app.text("삭제할게요").click();

  await expect(app.row("보관함")).toBeHidden();
});

test("keeps the screen on during uploads except while asking about duplicates", async () => {
  const { page } = app;
  await page.goto("/directory");
  await page.evaluate(() => {
    const wakeLocks = { acquired: 0, held: 0 };
    navigator.wakeLock.request = async () => {
      wakeLocks.acquired++;
      wakeLocks.held++;
      return Object.assign(new EventTarget(), {
        type: "screen" as const,
        released: false,
        onrelease: null,
        release: async () => void wakeLocks.held--,
      });
    };
    Object.assign(window, { wakeLocks });
  });
  const getWakeLocks = () =>
    page.evaluate(
      () => (window as unknown as { wakeLocks: { acquired: number; held: number } }).wakeLocks,
    );

  let continueUpload = () => {};
  const isBlocked = new Promise<void>((resolve) => (continueUpload = resolve));
  await page.route("**/api/upload/*/chunks/*", async (route) => {
    await isBlocked;
    await route.continue();
  });

  try {
    await page.locator("input[type=file]").setInputFiles([image]);
    await expect(app.text("업로드할게요")).toBeVisible();
    await expect.poll(getWakeLocks).toEqual({ acquired: 1, held: 0 });

    const request = page.waitForRequest("**/api/upload/*/chunks/*");
    await app.text("업로드할게요").click();
    await request;
    expect(await getWakeLocks()).toEqual({ acquired: 2, held: 1 });

    continueUpload();
    await expect.poll(getWakeLocks).toEqual({ acquired: 2, held: 0 });
  } finally {
    continueUpload();
    await page.unroute("**/api/upload/*/chunks/*");
  }
});
