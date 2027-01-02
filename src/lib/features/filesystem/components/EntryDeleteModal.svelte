<script lang="ts">
  import type { Entry } from "#lib/features/filesystem/index.ts";
  import { ActionModal } from "#lib/ui/index.ts";

  interface Props {
    entry: Entry | undefined;
    isOpen: boolean;
    onDeleteClick: () => Promise<boolean>;
  }

  let { entry, isOpen = $bindable(), onDeleteClick }: Props = $props();
</script>

{#if entry}
  {@const { name, type } = entry}
  <ActionModal
    bind:isOpen
    title="{name} {type === 'directory' ? '폴더를' : '파일을'} 삭제할까요?"
    confirmColor="danger"
    confirmText="삭제"
    onConfirmClick={onDeleteClick}
  >
    <p>
      {#if type === "directory"}
        삭제한 폴더는 되돌릴 수 없어요. <br />
        폴더 안의 모든 파일과 폴더도 함께 삭제돼요.
      {:else}
        삭제한 파일은 되돌릴 수 없어요.
      {/if}
    </p>
  </ActionModal>
{/if}
