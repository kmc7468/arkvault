<script lang="ts">
  import type { ConversionSupport } from "#lib/features/filesystem/index.ts";
  import { Button } from "#lib/ui/index.ts";

  interface Props {
    onConvertClick: () => void;
    support: ConversionSupport | undefined;
    track: "video" | "audio";
  }

  let { onConvertClick, support, track }: Props = $props();

  let isConvertible = $derived(support === "supported" || support === "silent");

  const titles = {
    video: "이 기기에서 재생할 수 없는 동영상이에요.",
    audio: "이 기기에서 소리를 재생할 수 없는 동영상이에요.",
  };
  const descriptions = {
    video: "변환하면 재생할 수 있어요. 원본은 그대로 보관돼요.",
    audio: "변환하면 소리도 들을 수 있어요. 원본은 그대로 보관돼요.",
  };
</script>

<div class="w-full space-y-4 rounded-xl bg-gray-100 p-4">
  <div class="space-y-1 break-keep">
    <p class="font-medium">{titles[track]}</p>
    <p class="text-sm text-gray-600">
      {#if !support}
        변환할 수 있는지 확인하고 있어요.
      {:else if support === "supported"}
        {descriptions[track]}
      {:else if support === "silent"}
        변환하면 재생할 수 있지만, 소리는 나오지 않아요. 원본은 그대로 보관돼요.
      {:else}
        변환할 수 없는 형식이에요. 다운로드해서 다른 앱으로 재생해 주세요.
      {/if}
    </p>
  </div>
  {#if isConvertible}
    <Button onclick={onConvertClick} class="w-full">변환하기</Button>
  {/if}
</div>
