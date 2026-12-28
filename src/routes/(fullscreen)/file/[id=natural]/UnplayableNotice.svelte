<script lang="ts">
  import { Button } from "#lib/ui/index.ts";

  interface Props {
    onConvertClick: () => void;
  }

  let { onConvertClick }: Props = $props();
</script>

<div class="w-full space-y-4 rounded-xl bg-gray-100 p-4">
  <div class="space-y-1 break-keep">
    <p class="font-medium">이 기기에서 재생할 수 없는 동영상이에요.</p>
    <p class="text-sm text-gray-600">변환하면 재생할 수 있어요. 원본은 그대로 보관돼요.</p>
  </div>
  <Button onclick={onConvertClick} class="w-full">변환하기</Button>
</div>
