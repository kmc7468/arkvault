import { expect, test } from "@playwright/test";
import { App } from "./support/app.ts";

let app: App;

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  app = await App.create(browser);
});

test.afterAll(async () => {
  await app.close();
});

test("navigates to the home after logging in and generating new keys", async () => {
  await app.login();
  await app.generateKeys();
  await app.page.waitForURL(/\/home/);
});

test("shows an error toast if changing the password fails", async () => {
  const { page } = app;
  await page.goto("/auth/change-password");
  await app.field("지금 비밀번호").fill("wrong-password");
  await app.field("새 비밀번호").fill("new-password-1234");
  await app.field("새 비밀번호 확인").fill("new-password-1234");
  await page.getByRole("button", { name: "비밀번호 바꾸기" }).click();

  await expect(page.getByRole("alert")).toContainText("비밀번호를 바꾸지 못했어요");
  await expect(page).toHaveURL(/\/auth\/change-password/);
});

test("doesn't generate keys again when logging in with stored keys", async () => {
  await app.page.goto("/profile");
  await app.text("로그아웃").click();
  await app.page.waitForURL(/\/auth\/login/);

  await app.login();
  await app.page.waitForURL(/\/home/);
});

test("waits for approval from another device on a new device", async ({ browser }) => {
  const device = await app.addDevice(browser);
  const { page } = device;

  try {
    await device.login();
    await device.generateKeys();
    await page.waitForURL(/\/client\/pending/);
    await expect(page.getByText("암호 키 지문", { exact: true })).toBeVisible();
    await expect(page.locator("body")).toContainText(/[0-9A-F]{4} [0-9A-F]{4}/);

    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/client\/pending/);

    await device.text("로그아웃").click();
    await page.waitForURL(/\/auth\/login/);
  } finally {
    await device.close();
  }
});
