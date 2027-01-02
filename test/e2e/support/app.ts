import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createHash, randomUUID } from "crypto";
import pg from "pg";
import type { Asset } from "./assets.ts";

export const BASE_URL = "http://127.0.0.1:4173";
export const CHUNK_SIZE = 4 * 1024 * 1024;
export const PASSWORD = "password1234";

// Argon2 hash of `PASSWORD`, as there is no way to sign up from the app
const PASSWORD_HASH =
  "$argon2id$v=19$m=65536,p=4,t=3$EoYOFfAXppmuwKnIlpIJHg$7WMPMiTlC+474Ch3Ov7z8if5gkjJpdl+e+YDrDXRk1Y";

export const sha256 = (buffer: Uint8Array) => createHash("sha256").update(buffer).digest("hex");

export const createDatabaseClient = async () => {
  const db = new pg.Client({
    host: "database",
    user: "arkvault",
    password: "e2e",
    database: "arkvault",
  });
  await db.connect();
  return db;
};

export const newContext = (browser: Browser) => {
  return browser.newContext({
    baseURL: BASE_URL,
    acceptDownloads: true,
    viewport: { width: 420, height: 900 },
  });
};

// Drives the app as a single user on a single device
export class App {
  private constructor(
    readonly context: BrowserContext,
    readonly page: Page,
    readonly db: pg.Client,
    readonly email: string,
    private readonly ownsDatabase = true,
  ) {}

  static async create(browser: Browser) {
    const db = await createDatabaseClient();
    const email = `e2e-${randomUUID()}@example.com`;
    await db.query(`INSERT INTO "user" (email, nickname, password) VALUES ($1, 'e2e', $2)`, [
      email,
      PASSWORD_HASH,
    ]);

    const context = await newContext(browser);
    return new App(context, await context.newPage(), db, email);
  }

  // Another device of the same user, which doesn't have the keys of this device
  async addDevice(browser: Browser) {
    const context = await newContext(browser);
    return new App(context, await context.newPage(), this.db, this.email, false);
  }

  async close() {
    await this.context.close();
    if (this.ownsDatabase) {
      await this.db.end();
    }
  }

  // Locators

  row(name: string) {
    const rows = this.page.locator("[data-entry-container]");
    // The names aren't displayed over thumbnails
    return rows
      .filter({ hasText: name })
      .or(rows.and(this.page.getByLabel(name)))
      .first();
  }

  // In the sheet for choosing categories
  categoryOption(name: string) {
    return this.page.getByRole("dialog").getByRole("checkbox", { name: new RegExp(`^${name}`) });
  }

  field(label: string) {
    return this.page.getByLabel(label, { exact: true });
  }

  text(text: string) {
    return this.page.getByText(text, { exact: true }).first();
  }

  get viewerMenuButton() {
    return this.page.locator("[data-viewer-header] button").last();
  }

  // Favorite, download, and information, respectively
  viewerButton(index: 0 | 1 | 2) {
    return this.page.locator("[data-viewer-footer] > div:last-child > button").nth(index);
  }

  // Only while files are being transferred
  get transferCount() {
    return this.page.getByRole("button", { name: /^전송 \d+개 진행 중$/ });
  }

  // Actions

  // Clicks a button of the opened modal
  async confirm(label: string) {
    await this.page
      .getByRole("dialog")
      .filter({ hasText: "취소" }) // The menu which opened the modal may still be closing
      .getByRole("button", { name: label, exact: true })
      .click();
  }

  async login() {
    await this.page.goto("/home");
    await this.page.waitForURL(/\/auth\/login/);
    await this.field("이메일").fill(this.email);
    await this.field("비밀번호").fill(PASSWORD);
    await this.text("로그인").click();
  }

  async generateKeys() {
    await this.page.waitForURL(/\/key\/generate/);
    await this.text("새 암호 키 만들기").click();
    await this.page.waitForURL(/\/key\/export/);
    await this.text("저장하지 않고 계속하기").click();
    await this.confirm("계속하기");
  }

  async signUp() {
    await this.login();
    await this.generateKeys();
    await this.page.waitForURL(/\/home/);
  }

  async openTab(label: string) {
    await this.page
      .getByRole("navigation")
      .getByRole("button", { name: label, exact: true })
      .click();
  }

  async openMenu(name: string) {
    await this.row(name).locator("[data-action-button]").click();
    await expect(this.page.getByRole("dialog")).toBeVisible();
  }

  async openCategorySheet(name: string) {
    await this.openMenu(name);
    await this.page.getByRole("dialog").getByRole("button", { name: "카테고리" }).click();
  }

  // On the page of the parent, or in the sheet for choosing categories
  async createCategory(name: string) {
    await this.page.getByRole("button", { name: "새 카테고리" }).last().click();
    const modal = this.page.getByRole("dialog").filter({ hasText: "취소" });
    await modal.getByLabel("카테고리 이름").fill(name);
    await this.confirm("만들기");
    await expect(modal).toHaveCount(0);
  }

  async requestCaching(name: string) {
    await this.openMenu(name);
    await this.text("앱에 보관").click();
  }

  async upload(assets: Asset[]) {
    await this.page.goto("/directory");
    await this.page.locator("input[type=file]").setInputFiles(assets);
    for (const { name } of assets) {
      await expect(this.row(name)).toBeVisible({ timeout: 60_000 });
    }

    // Wait until the uploads are finished
    await expect(this.page.locator("body")).not.toContainText(
      /대기 중|준비 중|암호화하는 중|업로드를 기다리는 중|\d% ·/,
      { timeout: 120_000 },
    );
  }

  async openFile(name: string) {
    await this.page.goto("/directory");
    return await this.openListedFile(name);
  }

  // Doesn't reload the page, which stops conversions
  async openListedFile(name: string) {
    await this.row(name).click();
    await this.page.waitForURL(/\/file\/[\da-f-]{36}/);
    return new URL(this.page.url()).pathname.split("/").pop() as Uuid;
  }

  // Database

  async getUserId() {
    const { rows } = await this.db.query<{ id: Uuid }>(`SELECT id FROM "user" WHERE email = $1`, [
      this.email,
    ]);
    return rows[0]!.id;
  }

  async getFileIds() {
    const { rows } = await this.db.query<{ id: Uuid; content_type: string }>(
      `SELECT f.id, f.content_type FROM file f JOIN "user" u ON f.user_id = u.id WHERE u.email = $1`,
      [this.email],
    );
    return new Map(rows.map(({ id, content_type }) => [content_type, id]));
  }

  async getFilePath(fileId: Uuid) {
    const { rows } = await this.db.query<{ path: string }>("SELECT path FROM file WHERE id = $1", [
      fileId,
    ]);
    return rows[0]!.path;
  }

  // As if it was requested by another device, since the app doesn't know about it
  async mutate(procedure: string, input: object) {
    const status = await this.page.evaluate(
      async ({ procedure, input }) => {
        const res = await fetch(`/api/trpc/${procedure}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ json: input }),
        });
        return res.status;
      },
      { procedure, input },
    );
    expect(status).toBe(200);
  }

  // Local database

  async readLocalRows(table: "directory" | "file" | "category" | "categoryPreference") {
    return await this.readRows<{ id: Uuid; [key: string]: unknown }>(
      `Filesystem-${await this.getUserId()}`,
      table,
    );
  }

  async readThumbnailCacheIndexes() {
    return await this.readRows<{ fileId: Uuid; userId: Uuid; updatedAt: Date }>(
      "CacheIndex",
      "thumbnailCache",
    );
  }

  private async readRows<T>(name: string, table: string): Promise<T[]> {
    return await this.page.evaluate(
      async ({ name, table }) => {
        const db = await new Promise<IDBDatabase | null>((resolve) => {
          const request = indexedDB.open(name);
          request.onupgradeneeded = () => request.transaction!.abort(); // Not created by the app yet
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => resolve(null);
        });
        if (!db) return [];

        try {
          return await new Promise<T[]>((resolve, reject) => {
            const request = db.transaction(table).objectStore(table).getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error!);
          });
        } finally {
          db.close();
        }
      },
      { name, table },
    );
  }

  async readFileCacheIndexes() {
    return await this.readRows<{ fileId: Uuid; size: number }>("CacheIndex", "fileCache");
  }

  async putCacheRows(table: "fileCache" | "setting", rows: object[]) {
    await this.page.evaluate(
      async ({ table, rows }) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open("CacheIndex");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error!);
        });
        const trx = db.transaction(table, "readwrite");
        rows.forEach((row) => trx.objectStore(table).put(row));
        await new Promise((resolve) => (trx.oncomplete = resolve));
        db.close();
      },
      { table, rows },
    );
  }

  // Service worker and cache

  // Smaller than what can be selected in the app
  async setCacheLimit(limit: number) {
    await this.putCacheRows("setting", [{ key: "fileCacheLimit", value: limit }]);
  }

  async fetchDecrypted(fileId: Uuid, range?: string) {
    return await this.page.evaluate(
      async ({ fileId, range }) => {
        const res = await fetch(`/_internal/decrypted-file/${fileId}`, {
          headers: range ? { Range: range } : {},
        });
        const buffer = await res.arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", buffer);
        return {
          status: res.status,
          size: buffer.byteLength,
          hash: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""),
          contentRange: res.headers.get("Content-Range"),
        };
      },
      { fileId, range },
    );
  }

  // Returns the hashes of the cached chunks of the file
  async readCache(fileId: Uuid, variant: "file" | "rendition" = "file") {
    return await this.page.evaluate(
      async ({ fileId, variant }) => {
        const chunks: Record<string, string> = {};
        try {
          const root = await navigator.storage.getDirectory();
          const cache = await root.getDirectoryHandle("cache");
          const files = await cache.getDirectoryHandle(variant);
          const directory = await files.getDirectoryHandle(fileId);
          for await (const handle of directory.values()) {
            if (handle.kind === "file" && /^\d+$/.test(handle.name)) {
              const buffer = await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer();
              const digest = await crypto.subtle.digest("SHA-256", buffer);
              chunks[handle.name] = Array.from(new Uint8Array(digest), (b) =>
                b.toString(16).padStart(2, "0"),
              ).join("");
            }
          }
        } catch {
          // Not cached
        }
        return chunks;
      },
      { fileId, variant },
    );
  }

  // Returns the names of the temporary directories of uploads
  async listUploadCaches() {
    return await this.page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const cache = await root.getDirectoryHandle("cache", { create: true });
      const upload = await cache.getDirectoryHandle("upload", { create: true });
      const names: string[] = [];
      for await (const name of upload.keys()) names.push(name);
      return names;
    });
  }

  async clearCache(fileId: Uuid, variant: "file" | "rendition" = "file") {
    await this.page.evaluate(
      async ({ fileId, variant }) => {
        const root = await navigator.storage.getDirectory();
        const cache = await root.getDirectoryHandle("cache", { create: true });
        const files = await cache.getDirectoryHandle(variant, { create: true });
        await files.removeEntry(fileId, { recursive: true }).catch(() => {});
      },
      { fileId, variant },
    );
  }

  // Waits until the chunks (all by default) are cached with the content of the asset
  async expectCached(fileId: Uuid, asset: Asset, chunkIndexes?: number[]) {
    const indexes = chunkIndexes ?? [...Array(Math.ceil(asset.buffer.length / CHUNK_SIZE)).keys()];
    const expected = Object.fromEntries(
      indexes.map((index) => [
        String(index),
        sha256(asset.buffer.subarray(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE)),
      ]),
    );
    await expect.poll(() => this.readCache(fileId)).toEqual(expected);
  }
}
