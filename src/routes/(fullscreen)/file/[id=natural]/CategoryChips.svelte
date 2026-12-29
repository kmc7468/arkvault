<script lang="ts">
  import type { FileInfo } from "#lib/features/filesystem/index.ts";
  import { Chip } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";

  type Category = FileInfo["categories"][number];

  interface Props {
    categories: Category[];
    onAddClick: () => void;
    onCategoryClick: (categoryId: number) => void;
    onCategoryRemoveClick: (category: Category) => void;
  }

  let { categories, onAddClick, onCategoryClick, onCategoryRemoveClick }: Props = $props();

  let sortedCategories = $derived(sortEntries([...categories]));
</script>

<div class="flex flex-wrap gap-2">
  {#each sortedCategories as category (category.id)}
    <Chip
      removable
      onclick={() => onCategoryClick(category.id)}
      onRemoveClick={() => onCategoryRemoveClick(category)}
    >
      {category.name}
    </Chip>
  {/each}
  <Chip outlined onclick={onAddClick}>+ 추가</Chip>
</div>
