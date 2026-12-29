import { expect, test } from "@playwright/test";
import { App } from "./support/app.ts";
import { loadFixture, type Asset } from "./support/assets.ts";

let app: App;
let asset: Asset;

// Appends an ignored box, as uploading the same content again requires confirmation
const createAsset = (name: string, mimeType = asset.mimeType): Asset => {
  const content = Buffer.from(`free${name}`);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(size.length + content.length);
  return { name, mimeType, buffer: Buffer.concat([asset.buffer, size, content]) };
};

const expectThumbnailVisible = async (name: string) => {
  const thumbnail = app.row(name).locator("img");
  await expect(thumbnail).toBeVisible();
  await expect
    .poll(() =>
      thumbnail.evaluate((element: HTMLImageElement) => [
        element.naturalWidth,
        element.naturalHeight,
      ]),
    )
    .toEqual([333, 250]);
};

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  asset = await loadFixture("image.heic", "image/heic");
});

test.afterAll(async () => {
  await app.close();
});

for (const [name, mimeType] of [
  ["image.heic", "image/heic"],
  ["image.heif", ""], // Browsers may report no type
] as const) {
  test(`displays ${name} with its colors`, async () => {
    await app.upload([createAsset(name, mimeType)]);
    await expectThumbnailVisible(name);
    await app.openFile(name);

    const image = app.page.locator(`[data-viewer-slide] img[alt="${name}"]`);
    await expect(image).toHaveAttribute("src", /^blob:/);
    await expect
      .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBe(640);

    const colors = await image.evaluate((element: HTMLImageElement) => {
      const canvas = document.createElement("canvas");
      canvas.width = element.naturalWidth;
      canvas.height = element.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(element, 0, 0);
      return [
        [160, 120],
        [480, 120],
        [160, 360],
        [480, 360],
      ].map(([x, y]) => [...context.getImageData(x!, y!, 1, 1).data.subarray(0, 3)]);
    });
    const expectedColors = [
      [220, 40, 40],
      [40, 180, 60],
      [40, 70, 210],
      [230, 200, 40],
    ];
    for (const [i, expected] of expectedColors.entries()) {
      for (const [j, value] of expected.entries()) {
        expect(Math.abs(colors[i]![j]! - value)).toBeLessThanOrEqual(8);
      }
    }
  });
}

test("generates the other thumbnails even if an image is corrupted", async () => {
  const names = ["1.heic", "2.heic", "3.heic"];
  await app.upload([
    { ...asset, name: "corrupted.heic", buffer: asset.buffer.subarray(0, 600) },
    ...names.map((name) => createAsset(name)),
  ]);
  for (const name of names) {
    await expectThumbnailVisible(name);
  }
  await expect(app.row("corrupted.heic").locator("img")).toBeHidden();

  await app.openFile("corrupted.heic");
  await expect(app.text("이미지를 표시하지 못했어요.")).toBeVisible();
});
