<script module lang="ts">
  import type { DataKey, SubCategoryInfo } from "#lib/features/filesystem/index.ts";

  export interface SelectedCategory {
    id: Uuid;
    parentId: CategoryId;
    dataKey?: DataKey;
    name: string;
  }
</script>

<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { CategoryLabel } from "#lib/features/filesystem/components/index.ts";
  import { ActionEntryButton } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";

  interface Props {
    categories: SubCategoryInfo[];
    categoryMenuIcon?: Component<SvelteHTMLElements["svg"]>;
    onCategoryClick: (category: SelectedCategory) => void;
    onCategoryMenuClick?: (category: SelectedCategory) => void;
  }

  let { categories, categoryMenuIcon, onCategoryClick, onCategoryMenuClick }: Props = $props();

  let categoriesWithName = $derived(sortEntries([...categories]));
</script>

{#if categoriesWithName.length > 0}
  <div>
    {#each categoriesWithName as category (category.id)}
      <ActionEntryButton
        onclick={() => onCategoryClick(category)}
        actionButtonIcon={categoryMenuIcon}
        actionButtonLabel="더보기"
        onActionButtonClick={() => onCategoryMenuClick?.(category)}
      >
        <CategoryLabel name={category.name} />
      </ActionEntryButton>
    {/each}
  </div>
{/if}
