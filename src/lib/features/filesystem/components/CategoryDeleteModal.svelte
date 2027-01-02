<script lang="ts">
  import { ActionModal } from "#lib/ui/index.ts";
  import type { SelectedCategory } from "./Categories.svelte";

  interface Props {
    category: SelectedCategory | undefined;
    isOpen: boolean;
    onDeleteClick: () => Promise<boolean>;
  }

  let { category, isOpen = $bindable(), onDeleteClick }: Props = $props();
</script>

{#if category}
  <ActionModal
    bind:isOpen
    title="{category.name} 카테고리를 삭제할까요?"
    confirmColor="danger"
    confirmText="삭제"
    onConfirmClick={onDeleteClick}
  >
    <p>
      모든 하위 카테고리도 함께 삭제돼요. <br />
      하지만 카테고리에 추가된 파일들은 삭제되지 않아요.
    </p>
  </ActionModal>
{/if}
