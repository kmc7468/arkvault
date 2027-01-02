<script lang="ts">
  import { Categories } from "#lib/features/filesystem/components/index.ts";
  import { useCategory, type LocalCategoryInfo } from "#lib/features/filesystem/index.ts";
  import { BottomDiv, BottomSheet, Button, FullscreenDiv } from "#lib/ui/index.ts";

  interface Props {
    isOpen: boolean;
    mode: "include" | "exclude";
    onSelectCategoryClick: (category: LocalCategoryInfo) => void;
  }

  let { isOpen = $bindable(), mode, onSelectCategoryClick }: Props = $props();

  let categoryId: CategoryId = $state("root");
  const category = useCategory(() => categoryId);
  let categoryInfo = $derived(category.current);

  $effect.pre(() => {
    if (isOpen) {
      categoryId = "root";
    }
  });
</script>

{#if categoryInfo?.exists}
  <BottomSheet bind:isOpen class="flex flex-col">
    <FullscreenDiv class="px-0!">
      <Categories
        categories={categoryInfo.subCategories}
        onCategoryClick={({ id }) => (categoryId = id)}
      />
      {#if categoryInfo.id !== "root"}
        <BottomDiv class="px-4 pt-2">
          <Button
            onclick={() => onSelectCategoryClick(categoryInfo as LocalCategoryInfo)}
            class="w-full"
          >
            {categoryInfo.name} 카테고리 {mode === "include" ? "꼭 포함하기" : "제외하기"}
          </Button>
        </BottomDiv>
      {/if}
    </FullscreenDiv>
  </BottomSheet>
{/if}
