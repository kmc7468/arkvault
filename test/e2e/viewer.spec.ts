import { expect, test, type CDPSession } from "@playwright/test";
import { App } from "./support/app.ts";
import { createLargeAsset, createMediaAssets } from "./support/assets.ts";

type Point = [x: number, y: number];

let app: App;
let cdp: CDPSession;
let ids: number[];

// Moves the fingers from the points to the others
const drag = async (from: Point[], to: Point[], steps = 10) => {
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: Point[]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });

  await send("touchStart", from);
  for (let step = 1; step <= steps; step++) {
    await send(
      "touchMove",
      from.map(([x, y], i) => [
        x + ((to[i]![0] - x) * step) / steps,
        y + ((to[i]![1] - y) * step) / steps,
      ]),
    );
    await app.page.waitForTimeout(16);
  }
  await send("touchEnd", []);
};

const swipeLeft = () => drag([[350, 400]], [[50, 400]]);
const swipeRight = () => drag([[50, 400]], [[350, 400]]);
const swipeUp = () => drag([[200, 500]], [[200, 300]]);
const swipeDown = () => drag([[200, 200]], [[200, 400]]);

const tap = async (x: number, y: number) => {
  await drag([[x, y]], [[x, y]], 0);
};

const tapInfoButton = async () => {
  const { x, y, width, height } = (await app.viewerButton(2).boundingBox())!;
  await tap(x + width / 2, y + height / 2);
};

const expectFileDisplayed = async (id: number) => {
  const slide = app.page.locator(`[data-viewer-slide="${id}"]`);
  await expect
    .poll(() => slide.evaluate((element) => Math.round(element.getBoundingClientRect().left)))
    .toBe(0);
  await expect(app.page).toHaveURL(new RegExp(`/file/${id}(\\?|$)`));
};

const getScale = async (id: number) => {
  return await app.page
    .locator(`[data-viewer-slide="${id}"] img[alt$=".png"]`)
    .evaluate((element) => {
      const { transform } = getComputedStyle(element.closest("[style*=transform]")!);
      return new DOMMatrix(transform).a;
    });
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  const { image, video } = await createMediaAssets(app.page);

  // Contents must differ, as uploading duplicates requires confirmation
  const createImage = (name: string) => ({
    ...image,
    name,
    buffer: Buffer.concat([image.buffer, Buffer.from(name)]),
  });
  await app.upload([
    createImage("1.png"),
    { ...video, name: "2.webm" },
    createLargeAsset(), // Skipped by the viewer
    createImage("3.png"),
    createImage("10.png"),
  ]);
  const { rows } = await app.db.query<{ id: number }>(
    `SELECT f.id FROM file f JOIN "user" u ON f.user_id = u.id
      WHERE u.email = $1 AND content_type != 'application/octet-stream'`,
    [app.email],
  );
  expect(rows.length).toBe(4);

  cdp = await app.context.newCDPSession(app.page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  ids = [];
  for (const name of ["1.png", "2.webm", "3.png", "10.png"]) {
    ids.push(await app.openFile(name));
  }
});

test.afterAll(async () => {
  await app.close();
});

test("swipes through media files in the order of the list", async () => {
  await app.openFile("1.png");
  await expectFileDisplayed(ids[0]!);
  for (const id of ids.slice(1)) {
    await swipeLeft();
    await expectFileDisplayed(id);
  }
  await swipeLeft(); // The last file
  await expectFileDisplayed(ids[3]!);
  await swipeRight();
  await expectFileDisplayed(ids[2]!);

  await app.page.goBack();
  await app.page.waitForURL(/\/directory/);
});

test("follows consecutive swipes", async () => {
  await app.openFile("1.png");
  await expectFileDisplayed(ids[0]!);
  for (let i = 0; i < 3; i++) {
    await drag([[350, 400]], [[50, 400]], 4);
    await app.page.waitForTimeout(150); // The slides are still moving
  }
  await expectFileDisplayed(ids[3]!);
});

test("continues swiping after a reload", async () => {
  await app.openFile("1.png");
  await swipeLeft();
  await expectFileDisplayed(ids[1]!);

  await app.page.reload();
  await expectFileDisplayed(ids[1]!);
  await swipeLeft();
  await expectFileDisplayed(ids[2]!);
});

test("jumps to a file from the filmstrip", async () => {
  await app.openFile("1.png");
  await app.page.locator(`[data-filmstrip-item="${ids[3]}"]`).click();
  await expectFileDisplayed(ids[3]!);
  await expect(app.page.locator(`img[alt="10.png"]`)).toBeVisible();
  await expect(app.page.locator("[data-filmstrip-item] [data-video-icon]")).toHaveCount(1);
});

test("hides everything but the image on tap", async () => {
  await app.openFile("1.png");
  const footer = app.page.locator("[data-viewer-footer]");
  await expect(footer).toBeVisible();
  await app.page.mouse.click(200, 400);
  await expect(footer).toBeHidden();
  await app.page.mouse.click(200, 400);
  await expect(footer).toBeVisible();
});

test("keeps the information open while swiping", async () => {
  const panel = app.page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await expect(app.page.locator(`img[alt="1.png"]`)).toBeVisible();
  await swipeUp();
  await expect(panel).toContainText("1.png");
  await expect(panel).toContainText("내 파일");

  await drag([[350, 250]], [[50, 250]]);
  await expect(panel).toContainText("2.webm");
  await swipeDown();
  await expect(panel).toBeHidden();
});

test("keeps the information open even if swiped while it is opening", async () => {
  const panel = app.page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await expect(app.page.locator(`img[alt="1.png"]`)).toBeVisible();
  await swipeUp();
  await drag([[350, 250]], [[50, 250]]);
  await app.page.waitForTimeout(500);
  await expect(panel).toContainText("2.webm");
});

test("closes the information by dragging any part of it", async () => {
  const panel = app.page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await expect(app.page.locator(`img[alt="1.png"]`)).toBeVisible();

  // The handle, the content, and the image
  for (const y of [507, 700, 200]) {
    await tapInfoButton(); // Browsers may ignore the first tap after a drag
    await expect(panel).toBeVisible({ timeout: 2000 });
    await app.page.waitForTimeout(300);
    await drag([[200, y]], [[200, y + 150]]);
    await expect(panel).toBeHidden({ timeout: 2000 });
    await expect(app.viewerButton(2)).toBeVisible();
  }

  await tapInfoButton();
  await app.page.waitForTimeout(300);
  await drag([[200, 507]], [[200, 540]], 20); // Too short
  await app.page.waitForTimeout(500);
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())!.y).toBeCloseTo(495, 0);
  expect((await panel.locator("> div").boundingBox())!.y).toBeCloseTo(495, 0);
});

test("returns to the list by dragging a file down", async () => {
  const { page } = app;
  const pager = page.locator("[data-viewer-pager]");
  for (const name of ["1.png", "2.webm"]) {
    const id = await app.openFile(name);
    await expect(page.locator(name === "1.png" ? `img[alt="1.png"]` : "video")).toBeVisible();

    await drag([[200, 300]], [[200, 350]]); // Too short
    await page.waitForTimeout(400);
    await expectFileDisplayed(id);
    expect((await pager.boundingBox())!.y).toBe(0);

    await drag([[200, 300]], [[200, 500]]);
    await page.waitForURL(/\/directory/);
    await expect(app.row(name)).toBeVisible();
  }

  // Moves the zoomed image instead
  const id = await app.openFile("1.png");
  await expect(page.locator(`img[alt="1.png"]`)).toBeVisible();
  await expect.poll(() => getScale(id)).toBe(1);
  await page.mouse.dblclick(200, 400);
  await expect.poll(() => getScale(id)).toBe(2.5);
  await drag([[200, 300]], [[200, 500]]);
  await page.waitForTimeout(400);
  await expectFileDisplayed(id);
});

test("opens the information right after a tap on the image", async () => {
  await app.openFile("1.png");
  await expect(app.page.locator(`img[alt="1.png"]`)).toBeVisible();
  await tap(200, 400);
  await tapInfoButton();
  await app.page.waitForTimeout(600);
  await expect(app.page.locator("[data-viewer-info]")).toBeVisible();
});

test("picks a category inside the information", async () => {
  const { page } = app;
  const panel = page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await app.viewerButton(2).click();
  await panel.getByText("+ 추가", { exact: true }).click();

  await panel.getByText("카테고리 추가하기", { exact: true }).click();
  await app.field("카테고리 이름").fill("여행");
  await app.text("만들기").click();
  await panel.locator("[data-entry-container]", { hasText: "여행" }).click();
  await expect(panel.getByText("여행 카테고리에 추가하기")).toBeVisible();

  await panel.locator("button").first().click(); // Back to the root
  await expect(panel.getByText("카테고리 선택")).toBeVisible();
  await panel.locator("[data-entry-container]", { hasText: "여행" }).click();
  await panel.getByText("여행 카테고리에 추가하기").click();
  await expect(panel.locator("div.flex-wrap > div", { hasText: "여행" })).toBeVisible();
});

test("zooms images by double taps and pinches", async () => {
  const id = ids[0]!;
  await app.openFile("1.png");
  await expect(app.page.locator(`img[alt="1.png"]`)).toBeVisible();
  await expect.poll(() => getScale(id)).toBe(1);

  await app.page.mouse.dblclick(200, 400);
  await expect.poll(() => getScale(id)).toBe(2.5);
  await swipeLeft(); // Moves the image instead of the slides
  await expectFileDisplayed(id);
  await app.page.mouse.dblclick(200, 400);
  await expect.poll(() => getScale(id)).toBe(1);

  await drag(
    [
      [180, 400],
      [240, 400],
    ],
    [
      [120, 400],
      [300, 400],
    ],
  );
  await expect.poll(() => getScale(id)).toBeCloseTo(3, 1);
  await drag(
    [
      [110, 400],
      [310, 400],
    ],
    [
      [190, 400],
      [230, 400],
    ],
  );
  await expect.poll(() => getScale(id)).toBe(1);
  await swipeLeft();
  await expectFileDisplayed(ids[1]!);
});

test("plays videos with its own controls", async () => {
  await app.openFile("2.webm");
  const video = app.page.locator("video");
  const isPaused = () => video.evaluate((element: HTMLVideoElement) => element.paused);

  // Not covered by the footer
  const footerTop = (await app.page.locator("[data-viewer-footer]").boundingBox())!.y;
  for (const button of await app.page.locator("input[type=range] ~ button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(footerTop);
  }

  // Seeking doesn't move the slides
  const { x, y, width, height } = (await app.page.locator("input[type=range]").boundingBox())!;
  const centerY = y + height / 2;
  await drag([[x + 10, centerY]], [[x + width / 2, centerY]]);
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime))
    .toBeGreaterThan(0.3);
  await expectFileDisplayed(ids[1]!);

  await app.page.locator("[data-play-button]").click();
  await expect(app.page.locator("[data-viewer-footer]")).toBeHidden();
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime))
    .toBeGreaterThan(0);
  await expect.poll(isPaused).toBe(true); // Ended
  await expect(app.page.locator("[data-viewer-footer]")).toBeVisible();
});

test("plays videos faster while they are held", async () => {
  const { page } = app;
  await app.openFile("2.webm");
  const video = page.locator("video");
  const getRate = () => video.evaluate((element: HTMLVideoElement) => element.playbackRate);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: Point[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  await expect(page.locator("[data-play-button]")).toBeVisible();

  // Paused
  await touch("touchStart", [[200, 250]]);
  await page.waitForTimeout(700);
  expect(await getRate()).toBe(1);
  await touch("touchEnd", []);
  await page.waitForTimeout(300);
  await expect(page.locator("[data-viewer-footer]")).toBeVisible(); // Not a tap

  await video.evaluate((element: HTMLVideoElement) => (element.loop = true));
  await page.locator("[data-play-button]").click();
  await expect(page.locator("[data-viewer-footer]")).toBeHidden();
  await touch("touchStart", [[200, 250]]);
  await expect.poll(getRate).toBe(2);
  await expect(page.getByText("2배속")).toBeVisible();
  await touch("touchMove", [[50, 250]]); // Doesn't move the slides
  await page.waitForTimeout(100);
  expect(await getRate()).toBe(2);
  await touch("touchEnd", []);
  await expect.poll(getRate).toBe(1);
  await expect(page.getByText("2배속")).toBeHidden();
  await expectFileDisplayed(ids[1]!);
  await expect(page.locator("[data-viewer-footer]")).toBeHidden(); // Not a tap

  // The next tap isn't ignored
  await tap(200, 250);
  await expect(page.locator("[data-viewer-footer]")).toBeVisible();
  await swipeLeft();
  await expectFileDisplayed(ids[2]!);
});

test("grows from the thumbnail and shrinks back to it", async () => {
  const { page } = app;
  await page.goto("/gallery");
  await expect(page.locator("img[data-thumbnail]")).toHaveCount(4);

  // Records the widths of the animated file at the beginning and the end
  await page.evaluate(() => {
    const widths: number[][] = ((window as unknown as { widths: number[][] }).widths = []);
    const startViewTransition = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = startViewTransition(update);
      void transition.ready.then(() => {
        const animation = document
          .getAnimations()
          .find(
            ({ effect }) =>
              (effect as KeyframeEffect).pseudoElement === "::view-transition-group(viewer-media)",
          )!;
        const getWidth = () =>
          parseFloat(
            getComputedStyle(document.documentElement, "::view-transition-group(viewer-media)")
              .width,
          );
        animation.pause();
        animation.currentTime = 0;
        const start = getWidth();
        animation.currentTime = 249.9;
        widths.push([Math.round(start), Math.round(getWidth())]);
        animation.finish();
      });
      return transition;
    };
  });
  const getWidths = () => page.evaluate(() => (window as unknown as { widths: number[][] }).widths);

  const thumbnailWidth = (await page.locator("img[data-thumbnail]").first().boundingBox())!.width;
  const expectWidths = async (index: number, expected: [number, number]) => {
    await expect.poll(async () => (await getWidths()).length).toBe(index + 1);
    const widths = (await getWidths())[index]!;
    expect(Math.abs(widths[0]! - expected[0])).toBeLessThanOrEqual(2);
    expect(Math.abs(widths[1]! - expected[1])).toBeLessThanOrEqual(2);
  };

  await page.locator(`img[data-thumbnail="${ids[0]}"]`).click();
  await page.waitForURL(/\/file\//);
  await expectWidths(0, [thumbnailWidth, 420]);

  // Another file than the opened one
  await page.locator("[data-filmstrip-item]:not(:has([data-video-icon]))").last().click();
  await page.waitForTimeout(600);
  const id = await page.locator("[data-viewer-media]").getAttribute("data-viewer-media");
  await drag([[200, 300]], [[200, 500]]);
  await page.waitForURL(/\/gallery/);
  await expectWidths(1, [420, thumbnailWidth]);
  await expect(page.locator(`img[data-thumbnail="${id}"]`)).toBeVisible();

  // Isn't left on the thumbnail
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll<HTMLElement>("img")].filter(
            ({ style }) => style.viewTransitionName,
          ).length,
      ),
    )
    .toBe(0);
});

test("returns to the gallery even if the viewer is still being opened", async () => {
  const { page } = app;
  for (let i = 0; i < 10; i++) {
    await page.goto("/gallery");
    await expect(page.locator("img[data-thumbnail]")).toHaveCount(4);
    await page.locator("img[data-thumbnail]").last().click();
    await page.waitForURL(/\/file\//);
    await page.evaluate(() => history.back());
    await page.waitForURL(/\/gallery/);
    await page.waitForTimeout(200);
    await expect(page.locator("img[data-thumbnail]")).toHaveCount(4, { timeout: 2000 });
    await expect(page.locator("[data-viewer-pager]")).toBeHidden();
  }
});

test("restores the scroll position of the gallery", async () => {
  const { page } = app;
  await page.setViewportSize({ width: 420, height: 120 }); // Few files are enough to scroll
  try {
    await page.goto("/gallery");
    await expect(page.locator("img[data-thumbnail]").first()).toBeVisible();
    await page.evaluate(() => scrollTo(0, 1000));
    const scrollY = await page.evaluate(() => window.scrollY);
    expect(scrollY).toBeGreaterThan(50);
    // Clicks of Playwright may scroll the page
    await page
      .locator("img[data-thumbnail]")
      .last()
      .evaluate((element: HTMLElement) => element.click());
    await page.waitForURL(/\/file\//);
    await page.goBack();
    await page.waitForURL(/\/gallery/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
  } finally {
    await page.setViewportSize({ width: 420, height: 900 });
  }
});
