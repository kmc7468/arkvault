<script lang="ts">
  import { Button } from "#lib/ui/index.ts";

  interface Props {
    onRetryClick: () => void;
  }

  let { onRetryClick }: Props = $props();
</script>

<div class="w-full space-y-4 rounded-xl bg-gray-100 p-4">
  <div class="space-y-1 break-keep">
    <p class="font-medium">동영상을 불러오지 못했어요.</p>
    <p class="text-sm text-gray-600">네트워크 연결을 확인하고 다시 시도해 주세요.</p>
  </div>
  <Button onclick={onRetryClick} class="w-full">다시 시도</Button>
</div>
