<script lang="ts">
  import { ActionModal } from "#lib/ui/index.ts";

  interface Props {
    isOpen: boolean;
    onDeleteClick: () => void;
  }

  let { isOpen = $bindable(), onDeleteClick }: Props = $props();
</script>

<ActionModal
  bind:isOpen
  title="앱에 보관된 파일을 모두 지울까요?"
  confirmColor="danger"
  confirmText="지우기"
  onConfirmClick={onDeleteClick}
>
  <p>원본은 서버에 남아 있어요.</p>
</ActionModal>
