<script lang="ts">
  import type { FavoriteEntry } from "#lib/features/favorites/index.ts";
  import { ActionModal } from "#lib/ui/index.ts";
  import { truncateString } from "#lib/utils/index.ts";

  interface Props {
    entry: FavoriteEntry | undefined;
    isOpen: boolean;
    onRemoveClick: () => Promise<boolean>;
  }

  let { entry, isOpen = $bindable(), onRemoveClick }: Props = $props();
</script>

{#if entry}
  {@const [object, topic] =
    entry.type === "directory" ? ["폴더를", "폴더는"] : ["파일을", "파일은"]}
  <ActionModal
    bind:isOpen
    title="'{truncateString(entry.name)}' {object} 즐겨찾기에서 해제할까요?"
    cancelText="아니요"
    confirmText="해제할게요"
    onConfirmClick={onRemoveClick}
  >
    <p>{topic} 삭제되지 않아요.</p>
  </ActionModal>
{/if}
