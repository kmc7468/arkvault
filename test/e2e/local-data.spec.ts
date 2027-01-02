import { expect, test } from "@playwright/test";
import { App } from "./support/app.ts";
import { createMediaAssets, type Asset } from "./support/assets.ts";

let app: App;
let image: Asset;
let imageId: Uuid;

const thumbnail = () => app.page.locator(`img[data-thumbnail][alt="${image.name}"]`);

const createDirectory = async (name: string) => {
  await app.page.goto("/directory");
  await app.page.locator("button.pointer-events-auto").click(); // Floating button
  await app.text("새 폴더").click();
  await app.field("폴더 이름").fill(name);
  await app.text("만들기").click();
  await expect(app.row(name)).toBeVisible();
};

// The names are encrypted, so there must be only one
const getOnlyId = async (table: "directory" | "category") => {
  const { rows } = await app.db.query<{ id: Uuid }>(
    `SELECT t.id FROM ${table} t JOIN "user" u ON t.user_id = u.id WHERE u.email = $1`,
    [app.email],
  );
  expect(rows).toHaveLength(1);
  return rows[0]!.id;
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  ({ image } = await createMediaAssets(app.page));
  await app.upload([image]);
  imageId = [...(await app.getFileIds()).values()][0]!;
});

test.afterAll(async () => {
  await app.close();
});

test("opens the database of the user even if logged in before its ID was stored", async () => {
  const { page } = app;
  const userId = await app.getUserId();
  await page.evaluate(() => localStorage.clear());
  await page.goto("/directory");

  await expect(app.row(image.name)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("activeUserId"))).toBe(userId);
  expect((await app.readLocalRows("file")).map(({ id }) => id)).toEqual([imageId]);
});

test("keeps the categories of a file and the preference after listing", async () => {
  const { page } = app;
  await page.goto("/collections");
  await app.createCategory("여행");
  await expect(app.row("여행")).toBeVisible();
  const categoryId = await getOnlyId("category");

  await app.row("여행").click();
  await page.waitForURL(/\/category\//);
  await app.createCategory("제주");
  const toggle = page.getByRole("switch", { name: "하위 카테고리의 파일도 보기" });
  await page.locator("label", { has: toggle }).click();
  await expect(toggle).toBeChecked();

  await app.mutate("category.updateFiles", { files: [imageId], add: [categoryId] });
  const getCategoryIds = async () => (await app.readLocalRows("file"))[0]?.categoryIds;
  await page.goto(`/file/${imageId}`);
  await expect.poll(getCategoryIds).toEqual([categoryId]);

  // Neither of the listings has them
  for (const path of ["/directory", "/collections"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(await getCategoryIds()).toEqual([categoryId]);

  await app.row("여행").click();
  await expect(app.row(image.name)).toBeVisible();
  await expect(toggle).toBeChecked();
});

test("keeps files of directories which have never been opened", async () => {
  const { page } = app;
  await createDirectory("사진");
  const directoryId = await getOnlyId("directory");
  await app.db.query("UPDATE file SET parent_id = $1 WHERE id = $2", [directoryId, imageId]);

  // As if it was a new device
  const name = `Filesystem-${await app.getUserId()}`;
  await page.goto("/favicon.png");
  await page.evaluate(
    (name) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = resolve;
        request.onerror = reject;
      }),
    name,
  );

  await page.goto("/photos");
  await expect.poll(() => app.readLocalRows("file")).toHaveLength(1);
  for (let i = 0; i < 2; i++) {
    await page.goto("/home");
    await expect(thumbnail()).toBeVisible();
    await page.waitForLoadState("networkidle");
  }
  expect(await app.readLocalRows("directory")).toEqual([]);
});

test("deletes the contents of directories deleted by other devices", async () => {
  const { page } = app;
  const directoryId = await getOnlyId("directory");
  await page.goto(`/directory/${directoryId}`);
  await expect(app.row(image.name)).toBeVisible();
  await expect.poll(() => app.readLocalRows("directory")).toHaveLength(1);
  expect(await app.readCache(imageId)).toHaveProperty("0");

  await app.mutate("directory.bulkDelete", { ids: [directoryId] });
  await page.goto("/directory");
  await expect.poll(() => app.readLocalRows("directory")).toEqual([]);
  expect(await app.readLocalRows("file")).toEqual([]);
});

test("deletes the caches of files deleted by other devices when logging in", async () => {
  const { page } = app;
  expect(await app.readCache(imageId)).toHaveProperty("0"); // Isn't listed locally anymore

  await page.goto("/profile");
  await app.text("로그아웃").click();
  await page.waitForURL(/\/auth\/login/);
  await app.login();
  await page.waitForURL(/\/home/);

  expect(await app.readCache(imageId)).toEqual({});
  await page.goto("/settings/storage");
  await expect(app.text("앱에 보관된 파일이 없어요.")).toBeVisible();
});
