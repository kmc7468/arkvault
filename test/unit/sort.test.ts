import { describe, expect, it } from "vitest";
import { SortBy, sortEntries } from "#lib/utils/sort.ts";

const entries = [
  { name: "b", date: new Date(2026, 0, 1) },
  { name: "10" },
  { name: "a", date: new Date(2026, 0, 1) },
  { name: "9", date: new Date(2025, 0, 1) },
];

describe("sortEntries", () => {
  it.each([
    [SortBy.NAME_ASC, ["9", "10", "a", "b"]],
    [SortBy.NAME_DESC, ["b", "a", "10", "9"]],
    [SortBy.DATE_ASC, ["9", "a", "b", "10"]],
    [SortBy.DATE_DESC, ["10", "a", "b", "9"]],
  ])("sorts entries by %s, and then by name", (sortBy, expected) => {
    expect(sortEntries([...entries], sortBy).map(({ name }) => name)).toEqual(expected);
  });
});
