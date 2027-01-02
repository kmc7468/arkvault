import { searchString } from "#lib/utils/search.ts";
import { sortEntries } from "#lib/utils/sort.ts";
import type { SubCategoryInfo } from "./types.ts";

export class CategoryTree {
  private readonly categories: Map<Uuid, SubCategoryInfo>;
  private readonly children: Map<CategoryId, SubCategoryInfo[]>;
  private readonly nameCounts: Map<string, number>;

  constructor(categories: SubCategoryInfo[]) {
    const sortedCategories = sortEntries([...categories]);
    this.categories = new Map(sortedCategories.map((category) => [category.id, category]));
    this.children = Map.groupBy(sortedCategories, ({ parentId }) => parentId);
    this.nameCounts = new Map(
      [...Map.groupBy(sortedCategories, ({ name }) => name)].map(([name, { length }]) => [
        name,
        length,
      ]),
    );
  }

  get(id: Uuid) {
    return this.categories.get(id);
  }

  getChildren(id: CategoryId) {
    return this.children.get(id) ?? [];
  }

  // From the root to the parent
  getAncestors(id: Uuid) {
    const ancestors: SubCategoryInfo[] = [];
    let parentId = this.categories.get(id)?.parentId;
    while (parentId && parentId !== "root") {
      const parent = this.categories.get(parentId);
      if (!parent) break; // Not loaded yet
      ancestors.unshift(parent);
      parentId = parent.parentId;
    }
    return ancestors;
  }

  // Returns the number of the given categories under each category
  countDescendants(ids: Iterable<Uuid>) {
    const counts = new Map<Uuid, number>();
    for (const id of ids) {
      for (const ancestor of this.getAncestors(id)) {
        counts.set(ancestor.id, (counts.get(ancestor.id) ?? 0) + 1);
      }
    }
    return counts;
  }

  // Includes the name of the parent if there are others with the same name
  getUniqueName(id: Uuid) {
    const { name } = this.categories.get(id)!;
    const parent = this.getAncestors(id).at(-1);
    return parent && this.nameCounts.get(name)! > 1 ? formatCategoryPath([parent, { name }]) : name;
  }

  search(query: string) {
    return [...this.categories.values()].filter(({ name }) => searchString(name, query));
  }
}

export const formatCategoryPath = (categories: { name: string }[]) => {
  return categories.map(({ name }) => name).join(" › ");
};
