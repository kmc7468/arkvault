<script lang="ts">
  import { tryAction } from "#lib/features/errors.ts";
  import { removeFileFromCategory, type FileInfo } from "#lib/features/filesystem/index.ts";
  import { ActionModal } from "#lib/ui/index.ts";
  import { truncateString } from "#lib/utils/index.ts";

  interface Props {
    category: FileInfo["categories"][number] | undefined;
    fileId: number;
    isOpen: boolean;
  }

  let { category, fileId, isOpen = $bindable() }: Props = $props();
</script>

{#if category}
  <ActionModal
    bind:isOpen
    title="'{truncateString(category.name)}' 카테고리에서 제거할까요?"
    cancelText="아니요"
    confirmText="제거할게요"
    onConfirmClick={() =>
      tryAction(
        () => removeFileFromCategory(fileId, category.id),
        "카테고리에서 파일을 제거하지 못했어요.",
      )}
  >
    <p>파일은 삭제되지 않아요.</p>
  </ActionModal>
{/if}
