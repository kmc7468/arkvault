<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import { SubCategories } from "#lib/features/filesystem/components/index.ts";
  import { addFileToCategory, useCategory } from "#lib/features/filesystem/index.ts";
  import { BottomDiv, Button, FullscreenDiv } from "#lib/ui/index.ts";

  import IconArrowBack from "~icons/material-symbols/arrow-back-rounded";

  interface Props {
    fileId: Uuid;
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
        () => addFileToCategory(fileId, categoryId as Uuid),
        "카테고리에 파일을 추가하지 못했어요.",
      )
    ) {
      onAdded();
    }
  };
</script>

{#if categoryInfo?.exists}
  <FullscreenDiv class="px-0!">
    <div>
      {#if onBackClick}
        <div class="flex items-center gap-x-1 px-2">
          <button
            onclick={goBack}
            class="flex size-11 shrink-0 items-center justify-center rounded-full text-2xl active:bg-fill"
          >
            <IconArrowBack />
          </button>
          <p class="truncate text-lg font-semibold">{categoryInfo.name ?? "카테고리 선택"}</p>
        </div>
      {/if}
      <SubCategories
        info={categoryInfo}
        onSubCategoryClick={({ id }) => (categoryId = id)}
        onSubCategoryCreateClick={() => onCreateClick(categoryId)}
        subCategoryCreatePosition="top"
      />
    </div>
    {#if categoryInfo.id !== "root"}
      <BottomDiv class="px-4 pt-2">
        <Button onclick={addToCategory} class="w-full">
          {categoryInfo.name} 카테고리에 추가하기
        </Button>
      </BottomDiv>
    {/if}
  </FullscreenDiv>
{/if}
