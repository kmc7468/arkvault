import { expect, test } from "@playwright/test";
import { App } from "./support/app.ts";
import { createMediaAssets, type Asset } from "./support/assets.ts";

let app: App;
let image: Asset;
let video: Asset;
const document: Asset = {
  name: "document.txt",
  mimeType: "text/plain",
  buffer: Buffer.from("document"),
};

const gridButton = () => app.page.getByRole("button", { name: "썸네일로 보기" });
const listButton = () => app.page.getByRole("button", { name: "목록으로 보기" });

const getWidth = async (name: string) => (await app.row(name).boundingBox())!.width;

// Three files fit in a row of the grid
const expectGrid = async (name: string) => {
  await expect(listButton()).toBeVisible();
  await expect(app.row(name)).toBeVisible();
  expect(await getWidth(name)).toBeLessThan(420 / 3);
};

const expectList = async (name: string) => {
  await expect(gridButton()).toBeVisible();
  await expect(app.row(name)).toBeVisible();
  expect(await getWidth(name)).toBeGreaterThan(420 / 2);
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  ({ image, video } = await createMediaAssets(app.page));
  await app.upload([image, video, document]);
});

test.afterAll(async () => {
  await app.close();
});

test("displays files of a directory as thumbnails with their names", async () => {
  const { page } = app;
  await page.goto("/directory");
  await expectList(image.name);
  await gridButton().click();

  for (const { name } of [image, video, document]) {
    await expectGrid(name);
    await expect(app.row(name).getByText(name, { exact: true })).toBeVisible();
  }
  await expect(app.row(image.name).locator("img")).toBeVisible();
  await expect(app.row(video.name).locator("[data-video-icon]")).toBeVisible();
  await expect(app.row(document.name).locator("img")).toBeHidden();
});

test("keeps the view mode after reloading", async () => {
  await app.page.reload();
  await expectGrid(image.name);
});

test("opens the menu of a file displayed as a thumbnail", async () => {
  const { page } = app;
  await app.openMenu(document.name);
  await app.text("이름 바꾸기").click();
  await app.field("이름").fill("renamed.txt");
  await page.getByRole("button", { name: "바꾸기", exact: true }).click();

  await expectGrid("renamed.txt");
  expect(new URL(page.url()).pathname).toBe("/directory"); // The file isn't opened
});

test("opens a file displayed as a thumbnail", async () => {
  await app.openListedFile(image.name);
  await expect(app.page.locator(`[data-viewer-slide] img[alt="${image.name}"]`)).toBeVisible();
});

test("displays a file being uploaded among thumbnails", async () => {
  const { page } = app;
  const isBlocked = Promise.withResolvers<void>();
  await page.route("**/api/upload/*/chunks/*", async (route) => {
    await isBlocked.promise;
    await route.continue();
  });

  try {
    await page.goto("/directory");
    await expectGrid(image.name);

    await page
      .locator("input[type=file]")
      .setInputFiles([{ ...document, name: "uploading.txt", buffer: Buffer.from("uploading") }]);
    await expect(page.getByTitle("uploading.txt")).toBeVisible();
    expect((await page.getByTitle("uploading.txt").boundingBox())!.width).toBeLessThan(420 / 3);

    isBlocked.resolve();
    await expectGrid("uploading.txt");
  } finally {
    isBlocked.resolve();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("displays files of a category in the same view mode", async () => {
  const { page } = app;
  await page.goto("/category");
  await app.text("카테고리 추가하기").click();
  await app.field("카테고리 이름").fill("여행");
  await app.text("만들기").click();
  await expect(app.row("여행")).toBeVisible();

  const { rows } = await app.db.query<{ id: Uuid }>(
    `SELECT c.id FROM category c JOIN "user" u ON c.user_id = u.id WHERE u.email = $1`,
    [app.email],
  );
  const fileIds = await app.getFileIds();
  for (const { mimeType } of [image, video]) {
    await app.mutate("category.addFile", { id: rows[0]!.id, file: fileIds.get(mimeType)! });
  }

  await app.row("여행").click();
  await expectGrid(image.name);
  await expectGrid(video.name);

  await app.row(image.name).locator("[data-action-button]").click();
  await app.text("제거할게요").click();
  await expect(app.row(image.name)).toBeHidden();

  await listButton().click();
  await expectList(video.name);
  await page.goto("/directory");
  await expectList(image.name);
});

test("displays favorites in the same view mode", async () => {
  const { page } = app;
  await page.goto("/directory");
  await app.openMenu(image.name);
  await app.text("즐겨찾기에 추가하기").click();
  await expect(app.text("즐겨찾기에 추가하기")).toBeHidden(); // The menu closes on success

  await page.goto("/favorites");
  await expectList(image.name);
  await gridButton().click();
  await expectGrid(image.name);

  await app.row(image.name).locator("[data-action-button]").click();
  await app.text("해제할게요").click();
  await expect(app.row(image.name)).toBeHidden();
});

test("displays search results in the same view mode", async () => {
  const { page } = app;
  await page.goto("/search");
  await page.locator("input").first().fill(video.name);
  await expectGrid(video.name);

  await listButton().click();
  await expectList(video.name);
});
