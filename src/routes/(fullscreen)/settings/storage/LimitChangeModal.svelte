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
    confirmText="바꾸기"
    onConfirmClick={onChangeClick}
  >
    <p>넘는 만큼 오래전에 본 파일부터 앱에서 바로 지워요. 원본은 서버에 남아 있어요.</p>
  </ActionModal>
{/if}
