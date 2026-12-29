import { describe, expect, it } from "vitest";
import { formatDuration } from "#lib/utils/format.ts";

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
