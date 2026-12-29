import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUrlSource } from "#lib/client/media/transcoding/byte-source.ts";
import { CHUNK_SIZE } from "#lib/shared/format/index.ts";

const content = Uint8Array.from({ length: CHUNK_SIZE * 2 + 100 }, (_, i) => (i * 31) % 251);

const fetchMock = vi.fn(async (_: string, init: { headers: { Range: string } }) => {
  const [start, end] = init.headers.Range.slice("bytes=".length).split("-").map(Number);
  const body = content.slice(start, end! + 1);
  // Node.js 22 may not support `Response.bytes`
  return Object.assign(
    new Response(body, {
      status: 206,
      headers: { "Content-Range": `bytes ${start}-${end}/${content.length}` },
    }),
    { bytes: async () => body },
  );
});

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createUrlSource", () => {
  it("reads ranges spanning multiple chunks", async () => {
    const source = await createUrlSource("/file");

    expect(source.size).toBe(content.length);
    for (const [start, end] of [
      [0, 10],
      [CHUNK_SIZE - 5, CHUNK_SIZE + 5],
      [CHUNK_SIZE - 5, content.length],
    ] as const) {
      expect(Buffer.compare(await source.read(start, end), content.slice(start, end))).toBe(0);
    }
  });

  it("requests each chunk only once", async () => {
    const source = await createUrlSource("/file");
    fetchMock.mockClear();

    await Promise.all([source.read(0, 10), source.read(10, 20), source.read(20, CHUNK_SIZE)]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects responses without the range", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 400 }) as never);

    await expect(createUrlSource("/file")).rejects.toThrow();
  });
});
