<script lang="ts">
  import { BottomSheet, Button } from "#lib/ui/index.ts";

  interface Props {
    onRetryClick: () => void;
    onContinueClick: () => void;
    isOpen: boolean;
  }

  let { onRetryClick, onContinueClick, isOpen = $bindable() }: Props = $props();
</script>

<BottomSheet bind:isOpen>
  <div class="space-y-5 px-4 pt-2 break-keep">
    <div class="space-y-1.5">
      <h2 class="text-lg font-semibold">키 파일이 잘 저장됐나요?</h2>
      <p class="text-muted">
        키 파일은 이 화면에서만 저장할 수 있어요. 파일이 있는지 다시 한번 확인해 주세요.
      </p>
    </div>
    <div class="flex gap-x-2">
      <Button color="gray" onclick={onRetryClick} class="flex-1">다시 저장하기</Button>
      <Button onclick={onContinueClick} class="flex-1">계속하기</Button>
    </div>
  </div>
</BottomSheet>
