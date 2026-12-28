<script lang="ts">
  import type { RenditionState } from "#lib/features/filesystem/index.ts";
  import { TextButton } from "#lib/ui/index.ts";

  interface Props {
    onCancelClick: () => void;
    state: RenditionState;
  }

  let { onCancelClick, state }: Props = $props();

  const statusTexts = {
    queued: "변환을 기다리는 중",
    converting: "재생용으로 변환하는 중",
    uploading: "변환한 동영상을 업로드하는 중",
  } satisfies Record<RenditionState["status"], string>;
</script>

<div class="flex w-full items-center justify-between rounded-xl bg-gray-100 p-3">
  <div>
    <p class="font-medium">{statusTexts[state.status]}</p>
    <p class="text-xs break-keep">
      {#if state.status !== "queued"}
        {Math.floor(state.progress * 100)}% ·
      {/if}
      끝날 때까지 이 앱을 닫거나 화면을 끄지 마세요.
    </p>
  </div>
  {#if state.status !== "uploading"}
    <div class="shrink-0">
      <TextButton onclick={onCancelClick}>취소</TextButton>
    </div>
  {/if}
</div>
