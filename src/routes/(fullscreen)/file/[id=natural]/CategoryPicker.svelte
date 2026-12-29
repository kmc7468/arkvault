<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import { SubCategories } from "#lib/features/filesystem/components/index.ts";
  import { addFileToCategory, useCategory } from "#lib/features/filesystem/index.ts";
  import { BottomDiv, Button, FullscreenDiv } from "#lib/ui/index.ts";

  import IconArrowBack from "~icons/material-symbols/arrow-back";

  interface Props {
    fileId: number;
    onAdded: () => void;
    onBackClick?: () => void;
    onCreateClick: (parentId: CategoryId) => void;
  }

  let { fileId, onAdded, onBackClick, onCreateClick }: Props = $props();

  let categoryId: CategoryId = $state("root");
  const category = useCategory(() => categoryId);
  let categoryInfo = $derived(category.current);

  const goBack = () => {
    if (categoryId === "root") {
      onBackClick?.();
    } else {
      categoryId = categoryInfo?.parentId ?? "root";
    }
  };

  const addToCategory = async () => {
    if (
      await tryAction(
        () => addFileToCategory(fileId, categoryId as number),
        "카테고리에 파일을 추가하지 못했어요.",
      )
    ) {
      onAdded();
    }
  };
</script>

{#if categoryInfo?.exists}
  <FullscreenDiv>
    <div>
      {#if onBackClick}
        <div class="flex items-center gap-x-1">
          <button onclick={goBack} class="-ml-1 rounded-full p-1 text-xl active:bg-black/4">
            <IconArrowBack />
          </button>
          <p class="truncate font-semibold">{categoryInfo.name ?? "카테고리 선택"}</p>
        </div>
      {/if}
      <SubCategories
        class={onBackClick ? "py-2" : "py-4"}
        info={categoryInfo}
        onSubCategoryClick={({ id }) => (categoryId = id)}
        onSubCategoryCreateClick={() => onCreateClick(categoryId)}
        subCategoryCreatePosition="top"
      />
    </div>
    {#if categoryInfo.id !== "root"}
      <BottomDiv>
        <Button onclick={addToCategory} class="w-full">
          {categoryInfo.name} 카테고리에 추가하기
        </Button>
      </BottomDiv>
    {/if}
  </FullscreenDiv>
{/if}
