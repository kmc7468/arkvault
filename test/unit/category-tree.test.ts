import { describe, expect, it } from "vitest";
import { CategoryTree, formatCategoryPath } from "#lib/features/filesystem/category-tree.ts";

// The names are used as the IDs
const id = (name: string) => name as Uuid;
const category = (id: string, parentId: string, name = id) => ({
  id: id as Uuid,
  parentId: parentId as CategoryId,
  name,
});

const tree = new CategoryTree([
  category("제주", "국내"),
  category("국내", "장소"),
  category("장소", "root"),
  category("가족", "root"),
  category("영수증", "root"),
  category("병원 영수증", "병원", "영수증"),
  category("병원", "root"),
]);

describe("CategoryTree", () => {
  it("returns the children sorted by name", () => {
    expect(tree.getChildren("root").map(({ name }) => name)).toEqual([
      "가족",
      "병원",
      "영수증",
      "장소",
    ]);
    expect(tree.getChildren(id("제주"))).toEqual([]);
  });

  it("returns the path to a category", () => {
    expect(formatCategoryPath(tree.getAncestors(id("제주")))).toBe("장소 › 국내");
    expect(tree.getAncestors(id("장소"))).toEqual([]);
  });

  it("counts the given categories under each of their ancestors", () => {
    expect(tree.countDescendants(["제주", "국내", "가족"].map(id))).toEqual(
      new Map([
        ["장소", 2],
        ["국내", 1],
      ]),
    );
  });

  it("includes the parent in the name only if it isn't unique", () => {
    expect(tree.getUniqueName(id("제주"))).toBe("제주");
    expect(tree.getUniqueName(id("병원 영수증"))).toBe("병원 › 영수증");
    expect(tree.getUniqueName(id("영수증"))).toBe("영수증");
  });

  it("searches all categories by name or initial consonants", () => {
    expect(tree.search("ㅇㅅㅈ").map(({ id }) => id)).toEqual(["영수증", "병원 영수증"]);
    expect(tree.search("제주")).toMatchObject([{ id: "제주" }]);
  });
});
