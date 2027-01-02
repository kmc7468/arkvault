<script lang="ts">
  import { goto } from "$app/navigation";
  import { tryAction } from "#lib/features/errors.ts";
  import { updateFileCategories, type FileInfo } from "#lib/features/filesystem/index.ts";
  import { Chip, showToast } from "#lib/ui/index.ts";
  import { sortEntries } from "#lib/utils/index.ts";

  type Category = FileInfo["categories"][number];

  interface Props {
    file: Pick<FileInfo, "id" | "categories">;
    onAddClick: () => void;
  }

  let { file, onAddClick }: Props = $props();

  let sortedCategories = $derived(sortEntries([...file.categories]));

  const removeCategory = async ({ id, name }: Category) => {
    const fileIds = [file.id];
    if (
      await tryAction(
        () => updateFileCategories(fileIds, { removed: [id] }),
        "카테고리에서 빼지 못했어요.",
      )
    ) {
      showToast(`${name} 카테고리에서 뺐어요.`, {
        label: "되돌리기",
        onclick: () =>
          void tryAction(
            () => updateFileCategories(fileIds, { added: [id] }),
            "카테고리에 다시 넣지 못했어요.",
          ),
      });
    }
  };
</script>

<div class="flex flex-wrap gap-2">
  {#each sortedCategories as category (category.id)}
    <Chip
      removable
      onclick={() => goto(`/category/${category.id}`)}
      onRemoveClick={() => removeCategory(category)}
      removeLabel="{category.name} 빼기"
    >
      {category.name}
    </Chip>
  {/each}
  <Chip outlined onclick={onAddClick}>+ 추가</Chip>
</div>
