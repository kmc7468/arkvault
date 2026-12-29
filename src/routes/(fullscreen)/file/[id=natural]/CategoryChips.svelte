<script lang="ts">
  import type { FileInfo } from "#lib/features/filesystem/index.ts";
  import { Chip } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";

  interface Props {
    categories: FileInfo["categories"];
    onAddClick: () => void;
    onCategoryClick: (categoryId: number) => void;
    onCategoryRemoveClick: (categoryId: number) => void;
  }

  let { categories, onAddClick, onCategoryClick, onCategoryRemoveClick }: Props = $props();

  let sortedCategories = $derived(sortEntries([...categories]));
</script>

<div class="flex flex-wrap gap-2">
  {#each sortedCategories as { id, name } (id)}
    <Chip
      removable
      onclick={() => onCategoryClick(id)}
      onRemoveClick={() => onCategoryRemoveClick(id)}
    >
      {name}
    </Chip>
  {/each}
  <Chip outlined onclick={onAddClick}>+ 추가</Chip>
</div>
