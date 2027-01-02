import { describe, expect, it } from "vitest";
import { searchString } from "#lib/utils/search.ts";

describe("searchString", () => {
  it.each([
    ["영수증", "영수"],
    ["영수증", "영ㅅ"],
    ["영수증", "ㅇㅅㅈ"],
    ["공연과 전시", "과전"],
    ["IMG_1000.JPG", "img_10"],
  ])("finds %s by %s", (original, query) => {
    expect(searchString(original, query)).toBe(true);
  });

  it.each([
    ["음식", "영수"],
    ["음식", "ㅇㅁ"],
    ["음식", " "],
  ])("doesn't find %s by %s", (original, query) => {
    expect(searchString(original, query)).toBe(false);
  });
});
