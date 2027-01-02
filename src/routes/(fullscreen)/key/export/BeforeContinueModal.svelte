<script lang="ts">
  import { ActionModal } from "#lib/ui/index.ts";

  interface Props {
    isOpen: boolean;
    onContinueClick: () => void;
  }

  let { isOpen = $bindable(), onContinueClick }: Props = $props();
</script>

<ActionModal
  bind:isOpen
  title="저장하지 않고 계속할까요?"
  confirmText="계속하기"
  onConfirmClick={onContinueClick}
>
  <p>키 파일은 유출을 막기 위해 이 화면에서만 저장할 수 있어요.</p>
</ActionModal>
