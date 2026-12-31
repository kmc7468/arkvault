<script lang="ts">
  import { ActionModal } from "#lib/ui/index.ts";

  interface Props {
    file: File | undefined;
    isOpen: boolean;
    onbeforeclose: () => void;
    onUploadClick: () => void;
  }

  let { file, isOpen = $bindable(), onbeforeclose, onUploadClick }: Props = $props();
</script>

{#if file}
  {@const { name } = file}
  <ActionModal
    bind:isOpen
    {onbeforeclose}
    title="{name} 파일이 이미 있어요"
    confirmText="업로드"
    onConfirmClick={onUploadClick}
  >
    <p>예전에 업로드한 파일이에요. 그래도 업로드할까요?</p>
  </ActionModal>
{/if}
