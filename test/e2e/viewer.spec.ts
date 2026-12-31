import { expect, test, type CDPSession, type Request } from "@playwright/test";
import { App } from "./support/app.ts";
import { createLargeAsset, createMediaAssets, createMinuteVideoAsset } from "./support/assets.ts";

type Point = [x: number, y: number];

let app: App;
let cdp: CDPSession;
let ids: Uuid[];

// Moves the fingers from the points to the others
const drag = async (from: Point[], to: Point[], steps = 10, session = cdp) => {
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: Point[]) =>
    session.send("Input.dispatchTouchEvent", {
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

const expectFileDisplayed = async (id: Uuid) => {
  const slide = app.page.locator(`[data-viewer-slide="${id}"]`);
  await expect
    .poll(() => slide.evaluate((element) => Math.round(element.getBoundingClientRect().left)))
    .toBe(0);
  await expect(app.page).toHaveURL(new RegExp(`/file/${id}(\\?|$)`));
};

const getScale = async (id: Uuid) => {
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
  const { rows } = await app.db.query<{ id: Uuid }>(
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
  await expect(app.page.locator(`[data-viewer-slide] img[alt="10.png"]`)).toBeVisible();
  await expect(app.page.locator("[data-filmstrip-item] [data-video-icon]")).toHaveCount(1);
});

test("centers the opened file in the filmstrip", async () => {
  for (const [i, name] of ["1.png", "2.webm", "3.png", "10.png"].entries()) {
    await app.openFile(name);
    const item = app.page.locator(`[data-filmstrip-item="${ids[i]}"]`);
    await expect(item).toBeVisible();
    await app.page.waitForTimeout(500);
    const { x, width } = (await item.boundingBox())!;
    expect(x + width / 2).toBeCloseTo(210, 0);
  }
});

test("doesn't request files already loaded by the gallery again", async () => {
  const { page } = app;
  const requestedIds = new Set<Uuid>();
  const handleRequest = (request: Request) => {
    if (!/\/api\/trpc\/[^?]*file\.get(,|\?|$)/.test(request.url())) return;
    const inputs = request.postDataJSON() as Record<string, { json: { id: Uuid } }>;
    Object.values(inputs).forEach(({ json }) => requestedIds.add(json.id));
  };

  const response = page.waitForResponse(/\/api\/trpc\/[^?]*file\.bulkGet/);
  await page.goto("/photos");
  await (await response).finished();
  await page.waitForTimeout(500);

  const galleryIds = await page
    .locator("img[data-thumbnail]")
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-thumbnail") as Uuid),
    );
  expect(galleryIds.length).toBe(4);
  page.on("request", handleRequest);
  try {
    await page.locator("img[data-thumbnail]").first().click();
    await expect(page.locator("[data-filmstrip-item]")).toHaveCount(4);
    await expectFileDisplayed(galleryIds[0]!);
    await page.waitForTimeout(500);
    expect(requestedIds).toContain(galleryIds[0]);
    expect(requestedIds).not.toContain(galleryIds[3]); // Only in the filmstrip

    requestedIds.clear();
    await swipeLeft();
    await expectFileDisplayed(galleryIds[1]!);
    await page.waitForTimeout(500);
    expect(requestedIds).toContain(galleryIds[1]);
    expect(requestedIds).not.toContain(galleryIds[0]);
  } finally {
    page.off("request", handleRequest);
  }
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
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
  await swipeUp();
  await expect(panel).toContainText("1.png");
  await expect(panel).toContainText("파일");

  await drag([[350, 250]], [[50, 250]]);
  await expect(panel).toContainText("2.webm");
  await swipeDown();
  await expect(panel).toBeHidden();
});

test("keeps the information open even if swiped while it is opening", async () => {
  const panel = app.page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
  await swipeUp();
  await drag([[350, 250]], [[50, 250]]);
  await app.page.waitForTimeout(500);
  await expect(panel).toContainText("2.webm");
});

test("closes the information by dragging any part of it", async () => {
  const panel = app.page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();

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

test("keeps the information open when the image is tapped", async () => {
  const panel = app.page.locator("[data-viewer-info]");
  await app.openFile("1.png");
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
  await swipeUp();
  await expect(panel).toContainText("1.png");

  await app.page.waitForTimeout(300);
  await tap(200, 200);
  await app.page.waitForTimeout(600); // Single taps are handled late
  await expect(panel).toBeVisible();
});

test("returns to the list by dragging a file down", async () => {
  const { page } = app;
  const pager = page.locator("[data-viewer-pager]");
  for (const name of ["1.png", "2.webm"]) {
    const id = await app.openFile(name);
    await expect(
      page.locator(name === "1.png" ? `[data-viewer-slide] img[alt="1.png"]` : "video"),
    ).toBeVisible();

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
  await expect(page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
  await expect.poll(() => getScale(id)).toBe(1);
  await page.mouse.dblclick(200, 400);
  await expect.poll(() => getScale(id)).toBe(2.5);
  await drag([[200, 300]], [[200, 500]]);
  await page.waitForTimeout(400);
  await expectFileDisplayed(id);
});

test("opens the information right after a tap on the image", async () => {
  await app.openFile("1.png");
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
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
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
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

test("keeps moving the zoomed image after it is released", async () => {
  const id = ids[0]!;
  const getX = () =>
    app.page.locator(`[data-viewer-slide="${id}"] img[alt="1.png"]`).evaluate((element) => {
      const { transform } = getComputedStyle(element.closest("[style*=transform]")!);
      return new DOMMatrix(transform).e;
    });
  await app.openFile("1.png");
  await expect(app.page.locator(`[data-viewer-slide] img[alt="1.png"]`)).toBeVisible();
  await expect.poll(() => getScale(id)).toBe(1);
  await app.page.mouse.dblclick(210, 450);
  await expect.poll(() => getScale(id)).toBe(2.5);

  await drag([[250, 450]], [[200, 450]], 5);
  await app.page.waitForTimeout(800);
  const x = await getX();
  expect(x).toBeLessThan(-60);

  // Stops if it is touched again
  await drag([[150, 450]], [[250, 450]], 5);
  await tap(210, 450);
  const stoppedX = await getX();
  expect(stoppedX).toBeGreaterThan(x + 90);
  await app.page.waitForTimeout(800);
  expect(await getX()).toBeCloseTo(stoppedX, 0);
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

test("keeps videos paused after jumping to a distant file and back", async () => {
  const { page } = app;
  await app.openFile("2.webm");
  const video = page.locator("video");
  await expect(page.locator("[data-play-button]")).toBeVisible();
  await video.evaluate((element: HTMLVideoElement) => (element.loop = true));
  await page.locator("[data-play-button]").click();
  await expect(page.locator("[data-viewer-footer]")).toBeHidden();
  await tap(200, 250);

  await page.locator(`[data-filmstrip-item="${ids[3]}"]`).click();
  await expectFileDisplayed(ids[3]!);
  await expect(video).toHaveCount(0);

  await page.evaluate(() => {
    const plays: Event[] = [];
    Object.assign(window, { plays });
    document.addEventListener("play", (event) => plays.push(event), { capture: true });
  });
  await page.locator(`[data-filmstrip-item="${ids[1]}"]`).click();
  await expectFileDisplayed(ids[1]!);
  await expect(page.locator("[data-play-button]")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { plays: Event[] }).plays.length)).toBe(0);
});

test("hides video controls a while after the last touch during playback", async () => {
  const { page } = app;
  await app.openFile("2.webm");
  const video = page.locator("video");
  const playButton = page.locator("[data-play-button]");
  const footer = page.locator("[data-viewer-footer]");
  const panel = page.locator("[data-viewer-info]");
  await expect(playButton).toBeVisible();
  await video.evaluate((element: HTMLVideoElement) => (element.loop = true));
  await page.waitForTimeout(2000);
  await expect(footer).toBeVisible(); // Paused

  await playButton.click();
  await page.waitForTimeout(500);
  await expect(footer).toBeVisible(); // Not immediately
  await expect(footer).toBeHidden();
  await expect(playButton).toBeHidden();
  await tap(200, 250);
  await expect(playButton).toBeVisible();

  // Not while being touched
  const { x, y, width, height } = (await page.locator("input[type=range]").boundingBox())!;
  const points = [{ x: x + width / 2, y: y + height / 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
  await page.waitForTimeout(2500);
  await expect(playButton).toBeVisible();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(playButton).toBeHidden();

  // Behind the information as well
  await swipeUp();
  await expect(panel).toContainText("2.webm");
  await tap(100, 150);
  await expect(playButton).toBeVisible();
  await expect(playButton).toBeHidden();
  await expect(panel).toBeVisible();

  await tap(100, 150);
  await playButton.click(); // Pause
  await page.waitForTimeout(2000);
  await expect(playButton).toBeVisible();
});

test("zooms only the video by pinches", async () => {
  const { page } = app;
  const id = await app.openFile("2.webm");
  const video = page.locator("video");
  const playButton = page.locator("[data-play-button]");
  const getVideoScale = () =>
    video.evaluate((element) => {
      const { transform } = getComputedStyle(element.closest("[style*=transform]")!);
      return new DOMMatrix(transform).a;
    });
  const pinch = (from: number, to: number) =>
    drag(
      [
        [210 - from, 300],
        [210 + from, 300],
      ],
      [
        [210 - to, 300],
        [210 + to, 300],
      ],
    );
  await expect(playButton).toBeVisible();
  const buttonBox = await playButton.boundingBox();

  await pinch(40, 120);
  await expect.poll(getVideoScale).toBeCloseTo(3, 1);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1); // Not by the browser
  expect(await playButton.boundingBox()).toEqual(buttonBox);
  await swipeLeft(); // Moves the video instead of the slides
  await expectFileDisplayed(id);

  await pinch(120, 30);
  await expect.poll(getVideoScale).toBe(1);
  await swipeLeft();
  await expectFileDisplayed(ids[2]!);
});

test("doesn't let the browser zoom the whole viewer by pinches", async () => {
  const { page } = app;
  await app.openFile("2.webm");
  await page.reload(); // Over a list, the overlay prevents it by itself
  await expect(page.locator("[data-play-button]")).toBeVisible();

  // The header, the controls, the filmstrip, and the buttons
  for (const selector of [
    "[data-viewer-header]",
    "input[type=range]",
    "[data-filmstrip-item]",
    "[data-viewer-footer] > div:last-child",
  ]) {
    const { y, height } = (await page.locator(selector).first().boundingBox())!;
    const centerY = y + height / 2;
    await drag(
      [
        [170, centerY],
        [250, centerY],
      ],
      [
        [90, centerY],
        [330, centerY],
      ],
    );
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => visualViewport!.scale), selector).toBe(1);
  }
});

test("grows from the thumbnail and shrinks back to it", async () => {
  const { page } = app;
  await page.goto("/photos");
  await expect(page.locator("img[data-thumbnail]")).toHaveCount(4);

  // Records the positions of the file while it is moving
  await page.evaluate(() => {
    const rects: DOMRect[] = [];
    Object.assign(window, { rects });
    const record = () => {
      const media = document.querySelector("[data-viewer-media]");
      if (media && media.closest("[style*=opacity]") === null) {
        rects.push(media.getBoundingClientRect());
      }
      requestAnimationFrame(record);
    };
    record();
  });
  const takeRects = () =>
    page.evaluate(() => (window as unknown as { rects: DOMRect[] }).rects.splice(0));
  const getThumbnailRect = async (id: Uuid) =>
    (await page.locator(`img[data-thumbnail="${id}"]`).boundingBox())!;

  const thumbnail = await getThumbnailRect(ids[0]!);
  await page.locator(`img[data-thumbnail="${ids[0]}"]`).click();
  await page.waitForURL(/\/file\//);
  await page.waitForTimeout(600);
  const opening = await takeRects();
  expect(opening[0]!.width).toBeLessThan(200);
  expect(Math.abs(opening[0]!.y - thumbnail.y)).toBeLessThan(150);
  expect(opening.at(-1)!.width).toBe(420);

  // Another file than the opened one
  const id = ids[2]!;
  await page.locator(`[data-filmstrip-item="${id}"]`).click();
  await expectFileDisplayed(id);
  await takeRects();
  await drag([[200, 300]], [[200, 500]]);
  await page.waitForURL(/\/photos/);
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(0);
  const closing = (await takeRects()).at(-1)!;
  const target = await getThumbnailRect(id);
  for (const key of ["x", "y", "width", "height"] as const) {
    expect(Math.abs(closing[key] - target[key])).toBeLessThanOrEqual(2);
  }
  await expect(page.locator(`img[data-thumbnail="${id}"]`)).toBeVisible();
});

test("grows from the thumbnails of other lists as well", async () => {
  const { page } = app;
  const id = ids[0]!;
  const media = page.locator("[data-viewer-media]");

  const expectAnimated = async () => {
    const thumbnail = page.locator(`img[data-thumbnail="${id}"]`);
    await expect(thumbnail).toBeVisible();
    const url = page.url();
    await page.evaluate(() => {
      const widths: number[] = [];
      Object.assign(window, { widths });
      const record = () => {
        const media = document.querySelector("[data-viewer-media]");
        if (media && media.closest("[style*=opacity]") === null) {
          widths.push(media.getBoundingClientRect().width);
        }
        requestAnimationFrame(record);
      };
      record();
    });
    const takeWidths = () =>
      page.evaluate(() => (window as unknown as { widths: number[] }).widths.splice(0));

    await thumbnail.click();
    await page.waitForURL(/\/file\//);
    await expect(media).toBeVisible();
    await page.waitForTimeout(600);
    const opening = await takeWidths();
    expect(opening[0]).toBeLessThan(200);
    expect(opening.at(-1)).toBe(420);

    await drag([[200, 300]], [[200, 500]]);
    await page.waitForURL(url);
    await expect(media).toHaveCount(0);
    expect((await takeWidths()).at(-1)).toBeCloseTo(44, 0);
    await expect(thumbnail).toBeVisible();
  };

  await page.goto("/directory");
  await expectAnimated();

  await page.goto("/collections");
  await page.locator("[data-entry-container]", { hasText: "여행" }).click();
  await expectAnimated();

  await page.goto("/search");
  await page.locator("[aria-pressed]", { hasText: "사진" }).click();
  await expectAnimated();
});

test("updates the lists behind the viewer", async () => {
  const { page } = app;
  const id = ids[0]!;
  const thumbnail = page.locator(`img[data-thumbnail="${id}"]`);
  // The heart, and the menu or the play icon
  const icons = page.locator("[data-entry-container], button", { has: thumbnail }).locator("svg");
  const toggleFavorite = async () => {
    await thumbnail.click();
    await expect(app.viewerButton(0)).toBeVisible();
    await page.waitForTimeout(500);
    await app.viewerButton(0).click();
    await page.waitForTimeout(500);
    await page.goBack();
    await expect(page.locator("[data-viewer-pager]")).toHaveCount(0);
  };

  for (const path of ["/home", "/directory", "/collections"]) {
    await page.goto(path);
    if (path === "/collections") {
      await page.locator("[data-entry-container]", { hasText: "여행" }).click();
    }
    await expect(thumbnail).toBeVisible();
    await page.waitForTimeout(500);
    const count = await icons.count();
    await toggleFavorite();
    await expect(icons).toHaveCount(count + 1);
    await toggleFavorite();
    await expect(icons).toHaveCount(count);
  }

  await toggleFavorite();
  await page.goto("/favorites");
  await toggleFavorite();
  await expect(page.getByText("즐겨찾기한 항목이 없어요.")).toBeVisible();
});

test("opens another file while the viewer is being closed", async () => {
  const { page } = app;
  await page.goto("/photos");
  await page.locator(`img[data-thumbnail="${ids[0]}"]`).click();
  await expect(page.locator("[data-viewer-footer]")).toBeVisible();
  await page.waitForTimeout(500);

  await page.evaluate((id) => {
    history.back();
    addEventListener(
      "popstate",
      () =>
        setTimeout(
          () => document.querySelector<HTMLElement>(`img[data-thumbnail="${id}"]`)!.click(),
          100,
        ),
      { once: true },
    );
  }, ids[2]!);
  await page.waitForURL(new RegExp(`/file/${ids[2]}`));
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(1);
  await expectFileDisplayed(ids[2]!);
  await expect(page.locator(`[data-viewer-slide] img[alt="3.png"]`)).toBeVisible();

  await page.goBack();
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(0);
  for (const id of ids) {
    await expect(page.locator(`img[data-thumbnail="${id}"]`)).toBeVisible();
  }
});

test("keeps the gallery up to date behind the viewer", async () => {
  const { page } = app;
  await page.goto("/photos");
  const thumbnail = page.locator("button", {
    has: page.locator(`img[data-thumbnail="${ids[0]}"]`),
  });
  const icons = await thumbnail.locator("svg").count();
  await thumbnail.click();
  await expect(app.viewerButton(0)).toBeVisible();
  await app.viewerButton(0).click();
  await page.waitForTimeout(500);
  await page.goBack();
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(0);
  await expect(thumbnail.locator("svg")).toHaveCount(icons + 1);
});

test("drops the file if there is no list behind the viewer", async () => {
  const { page } = app;
  const id = await app.openFile("10.png");
  await page.reload();
  await expectFileDisplayed(id);
  await expect(page.locator(`[data-viewer-slide] img[alt="10.png"]`)).toBeVisible();

  // Records the positions of the file, and whether the list is already displayed
  await page.evaluate((id) => {
    const positions: { left: number; top: number; hasList: boolean }[] = [];
    Object.assign(window, { positions });
    const record = () => {
      const slide = document.querySelector(`[data-viewer-slide="${id}"]`);
      if (slide) {
        const { left, top } = slide.getBoundingClientRect();
        const hasList = !!document.querySelector("[data-entry-container]");
        positions.push({ left, top, hasList });
      }
      requestAnimationFrame(record);
    };
    record();
  }, id);
  await drag([[200, 300]], [[200, 500]]);
  await page.waitForURL(/\/directory/);
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(0);
  await expect(app.row("1.png")).toBeVisible();

  const positions = await page.evaluate(
    () =>
      (window as unknown as { positions: { left: number; top: number; hasList: boolean }[] })
        .positions,
  );
  const tops = positions.map(({ top }) => top);
  expect(tops).toEqual(tops.toSorted((a, b) => a - b)); // Doesn't jump
  expect(tops.at(-1)).toBeGreaterThan(700);
  expect(positions.at(-1)!.hasList).toBe(true);
  expect(positions.every(({ left }) => Math.abs(left) < 1)).toBe(true); // Not another file

  await app.row("1.png").click(); // The list isn't covered
  await page.waitForURL(/\/file\//);
});

test("keeps the file if there is no page to return to", async () => {
  const [page] = await Promise.all([
    app.context.waitForEvent("page"),
    app.page.evaluate((id) => void window.open(`/file/${id}`), ids[0]!),
  ]);
  try {
    await page.setViewportSize({ width: 420, height: 900 });
    const image = page.locator(`[data-viewer-slide] img[alt="1.png"]`);
    const footer = page.locator("[data-viewer-footer]");
    await expect(image).toBeVisible();

    // Leaves an entry to go forward to
    await footer.locator("> div:last-child > button").nth(2).click();
    await page.locator("[data-viewer-info]").getByText("파일", { exact: true }).click();
    await page.waitForURL(/\/directory/);
    await page.goBack();
    await expect(image).toBeVisible();

    const popupCdp = await app.context.newCDPSession(page);
    await popupCdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await drag([[200, 300]], [[200, 500]], 10, popupCdp);
    await page.waitForTimeout(1000);
    expect((await page.locator("[data-viewer-pager]").boundingBox())!.y).toBe(0);
    await expect(footer).toHaveCSS("opacity", "1");
  } finally {
    await page.close();
  }
});

test("restores the viewer after a reload or a visit to another page", async () => {
  const { page } = app;
  await page.goto("/photos");
  await page.locator(`img[data-thumbnail="${ids[3]}"]`).click();
  await expect(page.locator("[data-viewer-footer]")).toBeVisible();
  await page.waitForTimeout(500);

  await app.viewerButton(2).click();
  await page.locator("[data-viewer-info]").getByText("파일", { exact: true }).click();
  await page.waitForURL(/\/directory/);
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(0); // Resumed if it is still being closed
  await page.goBack();
  await expectFileDisplayed(ids[3]!);
  await expect(page.locator("[data-viewer-footer]")).toBeVisible();

  await page.reload();
  await expectFileDisplayed(ids[3]!);
  await page.goBack();
  await page.waitForURL(/\/photos/);
  await expect(page.locator("img[data-thumbnail]")).toHaveCount(4);
  await expect(page.locator("[data-viewer-pager]")).toHaveCount(0);
});

test("returns to the gallery even if the viewer is still being opened", async () => {
  const { page } = app;
  for (let i = 0; i < 10; i++) {
    await page.goto("/photos");
    await expect(page.locator("img[data-thumbnail]")).toHaveCount(4);
    await page.locator("img[data-thumbnail]").last().click();
    await page.waitForURL(/\/file\//);
    await page.evaluate(() => history.back());
    await page.waitForURL(/\/photos/);
    await page.waitForTimeout(200);
    await expect(page.locator("img[data-thumbnail]")).toHaveCount(4, { timeout: 2000 });
    await expect(page.locator("[data-viewer-pager]")).toBeHidden();
  }
});

test("restores the scroll position of the gallery", async () => {
  const { page } = app;
  await page.setViewportSize({ width: 420, height: 120 }); // Few files are enough to scroll
  try {
    await page.goto("/photos");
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
    await page.waitForURL(/\/photos/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
  } finally {
    await page.setViewportSize({ width: 420, height: 900 });
  }
});

// Uploads another file, which the tests above don't expect
test("seeks videos by 10 seconds with double taps", async () => {
  const { page } = app;
  await app.upload([await createMinuteVideoAsset(page)]);
  await app.openFile("minute.webm");
  const video = page.locator("video");
  const footer = page.locator("[data-viewer-footer]");
  const getTime = () => video.evaluate((element: HTMLVideoElement) => element.currentTime);
  const doubleTap = async (x: number) => {
    await tap(x, 250);
    await tap(x, 250);
  };
  await expect(page.locator("[data-play-button]")).toBeVisible();

  await doubleTap(350);
  await expect.poll(getTime).toBeCloseTo(10, 0);
  await expect(page.getByText("10초")).toBeVisible();
  await tap(350, 250); // Each tap which follows seeks further
  await expect.poll(getTime).toBeCloseTo(20, 0);
  await expect(page.getByText("20초")).toBeVisible();
  await expect(page.getByText("20초")).toBeHidden();
  await expect(footer).toBeVisible(); // Not a tap

  await doubleTap(70);
  await expect.poll(getTime).toBeCloseTo(10, 0);
  await page.waitForTimeout(600);
  await doubleTap(70);
  await expect.poll(getTime).toBe(0);
  await page.waitForTimeout(600);

  // Doesn't count beyond the end
  const shortNotice = page.getByText("5초", { exact: true });
  await video.evaluate((element: HTMLVideoElement) => (element.currentTime = 55));
  await doubleTap(350);
  await expect(shortNotice).toBeVisible();
  await tap(350, 250);
  await expect.poll(getTime).toBe(60);
  await expect(shortNotice).toBeVisible();
  await expect(shortNotice).toBeHidden();
  await video.evaluate((element: HTMLVideoElement) => (element.currentTime = 0));

  // Taps on different sides aren't a double tap
  await tap(70, 250);
  await tap(350, 250);
  await expect(footer).toBeHidden();
  expect(await getTime()).toBe(0);

  // Keeps playing
  await page.locator("[data-viewer-slide] video").evaluate((element: HTMLVideoElement) => {
    void element.play();
  });
  await doubleTap(350);
  await expect.poll(getTime).toBeGreaterThanOrEqual(10);
  expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false);
  await expect(footer).toBeHidden();
});
