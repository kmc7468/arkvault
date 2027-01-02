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
  await app.text("새 폴더").click();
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

test("sorts files in the same order on every screen", async () => {
  const { page } = app;
  const getNames = () =>
    page
      .locator("[data-entry-container]")
      .evaluateAll((rows) => rows.map((row) => row.querySelector("p")!.textContent.trim()));
  const names = [image.name, large.name, video.name].sort();
  await expect.poll(getNames).toEqual(["문서", ...names]);

  await app.text("이름순").click();
  await page.getByRole("radio", { name: "이름 역순" }).click();
  await expect.poll(getNames).toEqual(["문서", ...names.toReversed()]);

  await page.goto("/search");
  await page.locator("input").first().fill(".");
  await expect.poll(getNames).toEqual(names.toReversed());

  await app.text("이름 역순").click();
  await page.getByRole("radio", { name: "이름순" }).click();
  await expect.poll(getNames).toEqual(names);
});

test("displays an image decrypted by the service worker", async () => {
  await app.openFile(image.name);

  const img = app.page.locator(`[data-viewer-slide] img[alt="${image.name}"]`);
  await expect(img).toHaveAttribute("src", /^\/_internal\/decrypted-file\/[\da-f-]{36}$/);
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
  await app.text("즐겨찾기").click();
  await expect(app.text("즐겨찾기")).toBeHidden(); // The menu closes on success

  await app.page.goto("/favorites");
  const remove = async () => {
    await app.openMenu(image.name);
    await app.text("즐겨찾기에서 빼기").click();
    await expect(app.row(image.name)).toBeHidden();
  };
  await remove();
  await app.text("되돌리기").click();
  await expect(app.row(image.name)).toBeVisible();
  await remove();

  await app.page.goto("/directory");
  await app.openMenu(image.name);
  await expect(app.text("즐겨찾기")).toBeVisible();
});

test("toggles a favorite from the viewer", async () => {
  await app.openFile(video.name);
  const button = app.viewerButton(0);
  await expect(button.locator("svg.text-red-500")).toBeHidden();
  const badge = app.page.locator("[data-filmstrip-item] [data-favorite-icon]");
  await expect(badge).toBeHidden();
  await button.click();
  await expect(button.locator("svg.text-red-500")).toBeVisible();
  await expect(badge).toBeVisible();
});

test("creates, fills, empties, renames, and deletes a category", async () => {
  const { page } = app;
  await page.goto("/collections");
  await app.createCategory("여행");
  await expect(app.row("여행")).toBeVisible();

  await app.openFile(image.name);
  await app.viewerButton(2).click();
  const chip = page.locator("[data-viewer-info] div.flex-wrap > div", { hasText: "여행" });
  await app.text("+ 추가").click();
  await app.categoryOption("여행").click();
  await app.text("완료").click();
  await expect(chip).toBeVisible();
  await chip.locator("button").click();
  await expect(chip).toBeHidden();
  const getToastBottom = async () => {
    const { y, height } = (await page.getByRole("alert").last().boundingBox())!;
    return page.viewportSize()!.height - y - height;
  };
  await expect.poll(getToastBottom).toBe(16); // There is no bottom bar
  await app.text("되돌리기").click();
  await expect(chip).toBeVisible();

  await page.goto("/collections");
  await app.row("여행").click();
  await page.waitForURL(/\/category\/[\da-f-]{36}/);
  await expect(app.row(image.name)).toBeVisible();
  await app.openCategorySheet(image.name);
  await expect(app.categoryOption("여행")).toBeChecked();
  await app.categoryOption("여행").click();
  await app.text("완료").click();
  await expect(app.row(image.name)).toBeHidden();
  await expect(app.text("카테고리가 비어 있어요")).toBeVisible();

  await page.goto("/collections");
  await app.openMenu("여행");
  await app.text("이름 바꾸기").click();
  await app.field("이름").fill("여행 기록");
  await page.getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(app.row("여행 기록")).toBeVisible();

  await app.openMenu("여행 기록");
  await app.text("삭제").click();
  await app.confirm("삭제");
  await expect(app.row("여행 기록")).toBeHidden();
});

test("dismisses a toast by dragging it down", async () => {
  const { page } = app;
  const cdp = await page.context().newCDPSession(page);
  const toast = page.getByRole("alert");
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y === undefined ? [] : [{ x: 100, y }],
    });
  const drag = async (from: number, distance: number) => {
    await touch("touchStart", from);
    for (let step = 1; step <= 10; step++) {
      await touch("touchMove", from + (distance * step) / 10);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(150); // Released without any speed
    await touch("touchEnd");
  };

  await page.goto("/favorites");
  await app.openMenu(video.name);
  await app.text("즐겨찾기에서 빼기").click();
  await expect(toast).toBeVisible();
  await page.waitForTimeout(300);
  const { y } = (await toast.boundingBox())!;

  // Not closed by itself while it is touched
  await touch("touchStart", y + 26);
  await page.waitForTimeout(5500);
  await expect(toast).toBeVisible();
  await touch("touchEnd");

  await drag(y + 26, 15);
  await page.waitForTimeout(400);
  await expect(toast.locator("> div")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");

  await drag(y + 26, 40);
  await expect(toast).toHaveCount(0, { timeout: 1000 });
  await expect(app.text("즐겨찾기한 항목이 없어요")).toBeVisible();
});

test("finds, creates, and chooses nested categories at once", async () => {
  const { page } = app;
  await page.goto("/collections");
  await app.createCategory("제주");
  await app.createCategory("장소");
  for (const [parent, name] of [
    ["장소", "국내"],
    ["국내", "제주"],
  ] as const) {
    await app.openMenu(parent);
    await app.createCategory(name);
    await app.row(parent).click();
    await expect(app.row(name)).toBeVisible();
  }

  await page.goto("/directory");
  const sheet = page.getByRole("dialog");
  await app.openCategorySheet(image.name);
  await sheet.getByRole("button", { name: "장소 하위 카테고리 1개 보기" }).click();
  await sheet.getByRole("button", { name: "국내 하위 카테고리 1개 보기" }).click();
  await expect(sheet.getByRole("heading", { name: "국내" })).toBeVisible();
  await expect(sheet.getByText("장소", { exact: true })).toBeVisible();
  await app.categoryOption("제주").click();
  await expect(sheet.getByText("국내 › 제주", { exact: true })).toBeVisible();

  await sheet.getByLabel("카테고리 이름").fill("ㅂㅅ");
  await expect(sheet.getByText("찾는 카테고리가 없어요")).toBeVisible();
  await sheet.getByLabel("카테고리 이름").fill("부산");
  await app.text("'부산' 만들기").click();
  await expect(app.categoryOption("부산")).toBeChecked();

  await sheet.getByRole("button", { name: "상위 카테고리로" }).click();
  await expect(sheet.getByText("하위에서 2개 골랐어요")).toBeVisible();
  await app.text("완료").click();
  await expect(sheet).toHaveCount(0);

  await app.openCategorySheet(image.name);
  await sheet.getByLabel("카테고리 이름").fill("ㅈㅈ");
  await expect(app.categoryOption("제주")).toHaveCount(2);
  await expect(app.categoryOption("제주 장소 › 국내")).toBeChecked();
});

test("searches by name", async () => {
  await app.page.goto("/search");
  await app.page.locator("input").first().fill("video");

  await expect(app.row(video.name)).toBeVisible();
  await expect(app.row(image.name)).toBeHidden();
});

test("filters search results by category and location", async () => {
  const { page } = app;
  const sheet = page.getByRole("dialog");
  const chip = (name: string) => page.locator("[aria-pressed]", { hasText: name });
  await page.goto("/search");
  await app.field("검색어").fill(""); // Restored if the page is opened again
  await chip("카테고리").click();
  await app.categoryOption("장소").click();
  await sheet.getByRole("button", { name: "결과 보기" }).click();
  await expect(app.row(image.name)).toBeVisible(); // In a subcategory
  await expect(app.row(video.name)).toBeHidden();

  await chip("카테고리 1").click();
  await sheet.getByRole("button", { name: "제외", exact: true }).click();
  await expect(sheet.getByText("포함하고 있어요")).toBeVisible();
  await app.categoryOption("장소").click();
  await expect(sheet.getByRole("button", { name: "포함", exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "결과 보기" }).click();
  await expect(app.row(video.name)).toBeVisible();
  await expect(app.row(image.name)).toBeHidden();

  await chip("카테고리 1").click();
  await sheet.getByRole("button", { name: "초기화" }).click();
  await sheet.getByRole("button", { name: "결과 보기" }).click();

  await page.goto("/directory");
  await app.row("보관함").click();
  await page.waitForURL(/\/directory\//);
  await app.openTab("검색");
  await app.field("검색어").fill(".");
  await expect(app.text("검색 결과가 없어요")).toBeVisible();
  await chip("보관함").click();
  await expect(app.row(image.name)).toBeVisible();
  await expect(app.text("결과 3개")).toBeVisible();
});

test("displays images and videos in the gallery", async () => {
  await app.page.goto("/photos");

  await expect(app.page.locator(`img[alt="${image.name}"]`)).toBeVisible();
  await expect(app.page.locator(`img[alt="${video.name}"]`)).toBeVisible();
  await expect(app.page.locator("[data-video-icon]")).toHaveCount(1);
});

test("sets a scene of a video as its thumbnail after confirmation", async () => {
  const { page } = app;
  const thumbnail = app.row(video.name).locator("img");
  await page.goto("/directory");
  const oldThumbnail = await thumbnail.getAttribute("src");

  await app.openFile(video.name);
  await page.locator("video").evaluate(async (element: HTMLVideoElement) => {
    if (element.readyState === 0) {
      await new Promise((resolve) => (element.onloadedmetadata = resolve));
    }
    element.currentTime = 1;
    await new Promise((resolve) => (element.onseeked = resolve));
  });
  const openSheet = async () => {
    await app.viewerMenuButton.click();
    await app.text("썸네일로 설정").click();
    await expect(app.text("이 장면을 썸네일로 설정할까요?")).toBeVisible();
    await expect(app.text("썸네일로 설정")).toBeHidden();
  };

  await openSheet();
  await expect(page.getByAltText("지금 썸네일")).toHaveAttribute("src", oldThumbnail!);
  await expect(page.getByAltText("새 썸네일")).toBeVisible();
  await page.mouse.click(10, 10); // Outside the sheet
  await expect(app.text("이 장면을 썸네일로 설정할까요?")).toBeHidden();

  await openSheet();
  await expect(page.getByAltText("지금 썸네일")).toHaveAttribute("src", oldThumbnail!);
  await app.text("설정하기").click();
  await expect(app.text("썸네일을 설정했어요.")).toBeVisible();

  await page.goto("/directory");
  await expect(thumbnail).toBeVisible();
  await expect(thumbnail).not.toHaveAttribute("src", oldThumbnail!);
});

test("regenerates missing thumbnails", async () => {
  const { rowCount } = await app.db.query(
    `DELETE FROM thumbnail WHERE file_id IN (
      SELECT f.id FROM file f JOIN "user" u ON f.user_id = u.id WHERE u.email = $1
    )`,
    [app.email],
  );
  expect(rowCount).toBe(2);

  await app.page.goto("/settings/storage");
  await expect(app.text("2개 파일에 썸네일이 없어요")).toBeVisible();
  await app.text("만들기").click();
  await expect(app.text("썸네일")).toBeHidden({ timeout: 60_000 });

  const { rows } = await app.db.query(
    `SELECT count(*)::int AS count FROM thumbnail t
      JOIN file f ON t.file_id = f.id JOIN "user" u ON f.user_id = u.id WHERE u.email = $1`,
    [app.email],
  );
  expect(rows[0].count).toBe(2);
});

test("lists finished uploads with their thumbnails", async () => {
  const { page } = app;
  const uploaded = {
    ...image,
    name: "uploaded.png",
    buffer: Buffer.concat([image.buffer, Buffer.from("uploaded")]),
  };
  await app.upload([uploaded]);

  await page.getByRole("button", { name: "전송", exact: true }).click();
  await page.waitForURL(/\/transfers/);
  await expect(app.text("업로드 완료")).toBeVisible();
  await expect(page.getByAltText(uploaded.name)).toBeVisible();
});

test("lists failed uploads until they are seen", async () => {
  const { page } = app;
  const failed = {
    ...image,
    name: "failed.png",
    buffer: Buffer.concat([image.buffer, image.buffer]),
  };
  // Before the navigation, as it may not be applied to a page being loaded
  await page.route("**/api/upload/*/chunks/*", (route) => route.abort());
  try {
    await page.goto("/directory");
    await page.locator("input[type=file]").setInputFiles([failed]);
    await expect(app.text("'failed.png' 파일을 업로드하지 못했어요.")).toBeVisible();
  } finally {
    await page.unroute("**/api/upload/*/chunks/*");
  }

  await page.getByRole("button", { name: "전송", exact: true }).click();
  await page.waitForURL(/\/transfers/);
  await expect(app.text("업로드하지 못했어요")).toBeVisible();
  await expect(app.text(failed.name)).toBeVisible();

  await page.goBack();
  await expect(app.row(image.name)).toBeVisible();
  await expect(page.getByRole("button", { name: "전송", exact: true })).toBeHidden();
});

test("deletes a file", async () => {
  await app.page.goto("/directory");
  await app.openMenu(large.name);
  await app.text("삭제").click();
  await app.confirm("삭제");
  await expect(app.row(large.name)).toBeHidden();

  await app.page.reload();
  await expect(app.row(image.name)).toBeVisible();
  await expect(app.row(large.name)).toBeHidden();
});

test("deletes a directory", async () => {
  await app.page.goto("/directory");
  await app.openMenu("보관함");
  await app.text("삭제").click();
  await app.confirm("삭제");

  await expect(app.row("보관함")).toBeHidden();
});

test("keeps the screen on during uploads except while asking about duplicates", async () => {
  const { page } = app;
  let continueUpload = () => {};
  const isBlocked = new Promise<void>((resolve) => (continueUpload = resolve));
  // Before loading the page, or Playwright may miss all requests passing through the service worker
  await page.route("**/api/upload/*/chunks/*", async (route) => {
    await isBlocked;
    await route.continue();
  });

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

  try {
    await page.locator("input[type=file]").setInputFiles([image]);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect.poll(getWakeLocks).toEqual({ acquired: 1, held: 0 });

    const request = page.waitForRequest("**/api/upload/*/chunks/*");
    await app.confirm("업로드");
    await request;
    expect(await getWakeLocks()).toEqual({ acquired: 2, held: 1 });

    continueUpload();
    await expect.poll(getWakeLocks).toEqual({ acquired: 2, held: 0 });
  } finally {
    continueUpload();
    await page.unroute("**/api/upload/*/chunks/*");
  }
});
