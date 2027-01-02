import { expect, test } from "@playwright/test";
import { App } from "./support/app.ts";
import { createMediaAssets } from "./support/assets.ts";

const LIST_REQUEST = /\/api\/trpc\/[^?]*file\.list(,|\?|$)/;

let app: App;

const thumbnail = (name: string) => app.page.locator(`img[data-thumbnail][alt="${name}"]`);

const getFileId = async (name: string) => {
  return (await thumbnail(name).getAttribute("data-thumbnail")) as Uuid;
};

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
  await app.signUp();
  const { image } = await createMediaAssets(app.page);

  // Contents must differ, as uploading duplicates requires confirmation
  await app.upload(
    ["1.png", "2.png", "3.png"].map((name) => ({
      ...image,
      name,
      buffer: Buffer.concat([image.buffer, Buffer.from(name)]),
    })),
  );
});

test.afterAll(async () => {
  await app.close();
});

test("displays known files before the server responds", async () => {
  const { page } = app;
  const response = Promise.withResolvers<void>();
  await page.route(LIST_REQUEST, async (route) => {
    await response.promise;
    await route.continue();
  });

  try {
    await page.goto("/photos");
    for (const name of ["1.png", "2.png", "3.png"]) {
      await expect(thumbnail(name)).toBeVisible({ timeout: 5000 });
    }
  } finally {
    response.resolve();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("adds and removes files changed by other devices", async () => {
  const { page } = app;
  await page.goto("/photos");
  const unknownId = await getFileId("1.png");
  const deletedId = await getFileId("2.png");

  await page.goto("/home"); // Not to be stored again by the gallery
  await app.mutate("file.bulkDelete", { ids: [deletedId] });
  await page.evaluate(
    async ({ unknownId, userId }) => {
      // As if it was uploaded by another device
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(`Filesystem-${userId}`);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error!);
      });
      await new Promise((resolve) => {
        const transaction = db.transaction("file", "readwrite");
        transaction.objectStore("file").delete(unknownId);
        transaction.oncomplete = resolve;
      });
      db.close();

      const root = await navigator.storage.getDirectory();
      const directory = await root.getDirectoryHandle("thumbnail");
      await (await directory.getDirectoryHandle(userId)).removeEntry(unknownId);
    },
    { unknownId, userId: await app.getUserId() },
  );

  await page.goto("/photos");
  await expect(thumbnail("1.png")).toBeVisible();
  await expect(thumbnail("2.png")).toBeHidden();
  await expect(thumbnail("3.png")).toBeVisible();

  // Isn't displayed even before the server responds
  await page.route(LIST_REQUEST, (route) => route.abort());
  try {
    await page.reload();
    await expect(thumbnail("1.png")).toBeVisible();
    await expect(app.text("서버에 연결할 수 없어요.")).toBeVisible();
    await expect(thumbnail("2.png")).toBeHidden();
  } finally {
    await page.unroute(LIST_REQUEST);
  }
});
