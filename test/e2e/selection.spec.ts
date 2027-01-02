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

const toolbar = () => app.page.getByRole("toolbar");
const action = (name: string) => toolbar().getByRole("button", { name });

const longPress = async (name: string) => {
  await app.row(name).click({ delay: 700 });
};

// In the order of selection
const select = async (...names: string[]) => {
  for (const [i, name] of names.entries()) {
    if (i === 0) {
      await longPress(name);
    } else {
      await app.row(name).click();
    }
    await expect(app.text(`${i + 1}개 선택`)).toBeVisible();
  }
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  ({ image, video } = await createMediaAssets(app.page));
  await app.upload([image, video, document]);

  await app.page.locator("button.pointer-events-auto").click(); // Floating button
  await app.text("새 폴더").click();
  await app.field("폴더 이름").fill("보관함");
  await app.confirm("만들기");
  await expect(app.row("보관함")).toBeVisible();
});

test.afterAll(async () => {
  await app.close();
});

test("selects entries after a long press until canceled", async () => {
  const { page } = app;
  const url = page.url();
  await select(image.name, "보관함");
  await expect(app.row(image.name)).toBeChecked();
  await expect(app.row(video.name)).not.toBeChecked();
  await expect(page.getByRole("navigation")).toBeHidden();

  // Only for files
  await expect(action("카테고리")).toBeDisabled();
  await expect(action("다운로드")).toBeDisabled();
  await expect(action("앱에 보관")).toBeEnabled();

  await app.text("모두 선택").click();
  await expect(app.text("4개 선택")).toBeVisible();
  await page.getByRole("button", { name: "선택 취소" }).click();
  await expect(toolbar()).toBeHidden();
  await expect(page.getByRole("navigation")).toBeVisible();

  await select(image.name);
  await app.row(image.name).click();
  await expect(toolbar()).toBeHidden();
  expect(page.url()).toBe(url);
});

test("adds several entries to favorites, and removes them with undo", async () => {
  const { page } = app;
  await page.goto("/directory");
  await select(image.name, "보관함");
  await action("즐겨찾기").click();
  await expect(toolbar()).toBeHidden();

  await page.goto("/favorites");
  await select(image.name, "보관함");
  await action("즐겨찾기").click();
  await expect(app.text("즐겨찾기한 항목이 없어요")).toBeVisible();
  await app.text("되돌리기").click();
  await expect(app.row(image.name)).toBeVisible();
  await expect(app.row("보관함")).toBeVisible();
});

test("cancels the selection instead of going back", async () => {
  const { page } = app;
  await page.goto("/collections");
  await app.text("모두 보기").click();
  await page.waitForURL(/\/favorites/);
  await select(image.name);
  await page.goBack();
  await expect(toolbar()).toBeHidden();
  await expect(app.row(image.name)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/favorites");

  await page.goBack();
  await page.waitForURL(/\/collections/);
});

test("changes the categories of several files at once", async () => {
  const { page } = app;
  const sheet = page.getByRole("dialog");
  await page.goto("/directory");
  await app.openCategorySheet(image.name);
  await app.createCategory("여행");
  await app.text("완료").click();
  await expect(sheet).toHaveCount(0);

  await select(image.name, video.name);
  await action("카테고리").click();
  await expect(sheet.getByText("파일 2개", { exact: true })).toBeVisible();
  await expect(sheet.getByText("파일 2개 중 1개")).toBeVisible();
  await expect(app.categoryOption("여행")).toHaveAttribute("aria-checked", "mixed");
  await app.categoryOption("여행").click();
  await expect(app.categoryOption("여행")).toBeChecked();
  await app.text("완료").click();
  await expect(toolbar()).toBeHidden();

  await app.openTab("모음");
  await app.row("여행").click();
  await expect(app.text("파일 2개")).toBeVisible();
});

test("downloads several files one by one", async () => {
  const { page } = app;
  const names: string[] = [];
  page.on("download", (download) => names.push(download.suggestedFilename()));
  await page.goto("/directory");
  await select(document.name, image.name, video.name);
  await action("다운로드").click();
  await expect(toolbar()).toBeHidden();
  await expect.poll(() => names.toSorted()).toEqual([document, image, video].map((a) => a.name));
});

test("caches several files", async () => {
  const { page } = app;
  const fileIds = await app.getFileIds();
  for (const { mimeType } of [image, document]) {
    await app.clearCache(fileIds.get(mimeType)!);
  }
  await page.goto("/directory");
  await select(document.name, image.name);
  await action("앱에 보관").click();
  await expect(app.text("파일 2개를 앱에 보관했어요.")).toBeVisible();
});

test("deletes several entries displayed as thumbnails", async () => {
  const { page } = app;
  await page.goto("/directory");
  await page.getByRole("button", { name: "썸네일로 보기" }).click();
  await select(image.name, document.name, "보관함");
  await action("삭제").click();
  await expect(app.text("폴더 1개와 파일 2개를 삭제할까요?")).toBeVisible();
  await app.confirm("삭제");

  await expect(toolbar()).toBeHidden();
  for (const name of [image.name, document.name, "보관함"]) {
    await expect(app.row(name)).toBeHidden();
  }
  await expect(app.row(video.name)).toBeVisible();
});
