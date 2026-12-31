import { describe, expect, it } from "vitest";
import { formatDuration, formatFileSize, formatMonthDay } from "#lib/utils/format.ts";

describe("formatDuration", () => {
  it.each([
    [0, "0:00"],
    [9.9, "0:09"],
    [75, "1:15"],
    [3661, "1:01:01"],
  ])("formats %d seconds", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("formatFileSize", () => {
  it.each([
    [512, "512 B"],
    [1536, "1.5 KiB"],
    [16 * 1024 ** 3, "16 GiB"],
    [1.1 * 1024 ** 3, "1.1 GiB"],
  ])("formats %d bytes", (size, expected) => {
    expect(formatFileSize(size)).toBe(expected);
  });
});

describe("formatMonthDay", () => {
  const now = new Date(2026, 11, 31);

  it("omits the year if it is this year", () => {
    expect(formatMonthDay(new Date(2026, 0, 5), now)).toBe("1월 5일");
  });

  it("includes the year otherwise", () => {
    expect(formatMonthDay(new Date(2025, 11, 31), now)).toBe("2025년 12월 31일");
  });
});
