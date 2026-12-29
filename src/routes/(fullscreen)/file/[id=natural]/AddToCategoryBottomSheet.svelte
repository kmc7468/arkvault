<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import { CategoryCreateModal } from "#lib/features/filesystem/components/index.ts";
  import { createCategory } from "#lib/features/filesystem/index.ts";
  import { BottomSheet } from "#lib/ui/index.ts";
  import CategoryPicker from "./CategoryPicker.svelte";

  interface Props {
    fileId: number;
    isOpen: boolean;
  }

  let { fileId, isOpen = $bindable() }: Props = $props();

  let parentCategoryId: CategoryId = $state("root");
  let isCategoryCreateModalOpen = $state(false);
</script>

<BottomSheet bind:isOpen class="flex flex-col">
  <CategoryPicker
    {fileId}
    onAdded={() => (isOpen = false)}
    onCreateClick={(parentId) => {
      parentCategoryId = parentId;
      isCategoryCreateModalOpen = true;
    }}
  />
</BottomSheet>

<CategoryCreateModal
  bind:isOpen={isCategoryCreateModalOpen}
  onCreateClick={(name: string) =>
    tryAction(() => createCategory(parentCategoryId, name), "카테고리를 만들지 못했어요.")}
/>
