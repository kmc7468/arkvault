<script lang="ts">
  import type { Entry } from "#lib/features/filesystem/index.ts";
  import { ActionModal } from "#lib/ui/index.ts";

  interface Props {
    entries: Entry[];
    isOpen: boolean;
    onDeleteClick: () => Promise<boolean>;
  }

  let { entries, isOpen = $bindable(), onDeleteClick }: Props = $props();

  let directoryCount = $derived(entries.filter(({ type }) => type === "directory").length);
  let fileCount = $derived(entries.length - directoryCount);
  let topic = $derived(directoryCount === 0 ? "파일은" : fileCount === 0 ? "폴더는" : "항목은");
  let object = $derived.by(() => {
    if (entries.length === 1) {
      return `${entries[0]!.name} ${directoryCount > 0 ? "폴더를" : "파일을"}`;
    }
    return [
      ...(directoryCount > 0 ? [`폴더 ${directoryCount}개`] : []),
      ...(fileCount > 0 ? [`파일 ${fileCount}개`] : []),
    ]
      .join("와 ")
      .concat("를");
  });
</script>

{#if entries.length > 0}
  <ActionModal
    bind:isOpen
    title="{object} 삭제할까요?"
    confirmColor="danger"
    confirmText="삭제"
    onConfirmClick={onDeleteClick}
  >
    <p>
      삭제한 {topic} 되돌릴 수 없어요.
      {#if directoryCount > 0}
        <br />
        폴더 안의 모든 파일과 폴더도 함께 삭제돼요.
      {/if}
    </p>
  </ActionModal>
{/if}
