import mime from "mime";
import { describe, expect, it } from "vitest";
import { getContentType } from "#lib/client/media/content-type.ts";

describe("getContentType", () => {
  it("keeps standard types", () => {
    expect(getContentType({ name: "video.bin", type: "video/mp4" })).toBe("video/mp4");
  });

  it.each([
    ["video.avi", "video/avi", "video/x-msvideo"],
    ["video.avi", "", "video/x-msvideo"],
    ["video.VOB", "", "video/x-ms-vob"],
    ["video.mkv", "video/matroska", "video/x-matroska"],
    ["video.m2ts", "video/mp2ts", "video/mp2t"],
    ["video.wmv", "application/octet-stream", "video/x-ms-wmv"],
    ["image.heic", "", "image/heic"],
  ])("infers the type of %s reported as '%s'", (name, type, expected) => {
    expect(getContentType({ name, type })).toBe(expected);
  });

  it.each(["unknown", "archive.unknown-extension"])("falls back to a generic type: %s", (name) => {
    const type = getContentType({ name, type: "" });
    expect(type).toBe("application/octet-stream");
    expect(mime.getExtension(type)).not.toBeNull(); // Accepted by the server
  });
});
