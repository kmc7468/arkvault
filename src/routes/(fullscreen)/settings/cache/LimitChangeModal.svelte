<script lang="ts">
  import { ActionModal } from "#lib/ui/index.ts";
  import { formatLimit } from "./service.ts";

  interface Props {
    isOpen: boolean;
    limit: number | undefined;
    onChangeClick: () => void;
  }

  let { isOpen = $bindable(), limit, onChangeClick }: Props = $props();
</script>

{#if limit !== undefined}
  <ActionModal
    bind:isOpen
    title="용량 제한을 {formatLimit(limit)}로 바꿀까요?"
    cancelText="아니요"
    confirmText="바꿀게요"
    onConfirmClick={onChangeClick}
  >
    <p>제한을 넘는 만큼 읽은 지 오래된 파일의 캐시부터 바로 삭제돼요.</p>
    <p>원본 파일은 삭제되지 않아요.</p>
  </ActionModal>
{/if}
