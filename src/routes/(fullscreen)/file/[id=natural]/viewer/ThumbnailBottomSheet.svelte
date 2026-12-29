<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import type { FileInfo } from "#lib/features/filesystem/index.ts";
  import { BottomDiv, BottomSheet, Button, FullscreenDiv } from "#lib/ui/index.ts";

  import IconArrowForward from "~icons/material-symbols/arrow-forward";

  interface Props {
    info: FileInfo;
    isOpen: boolean;
    newThumbnailUrl: string | undefined;
    onConfirmClick: () => void;
  }

  let { info, isOpen = $bindable(), newThumbnailUrl, onConfirmClick }: Props = $props();

  let thumbnail = $derived(isOpen ? getFileThumbnail(info) : undefined);
</script>

<BottomSheet bind:isOpen class="flex flex-col">
  <FullscreenDiv>
    <div class="space-y-6 py-6">
      <p class="text-lg font-bold">이 장면을 썸네일로 설정할까요?</p>
      <div class="flex items-center justify-center gap-x-4">
        {#snippet preview(url: string | undefined, label: string)}
          <div class="space-y-2 text-center">
            {#if url}
              <img src={url} alt={label} class="size-28 rounded-xl object-cover" />
            {:else}
              <div class="size-28 rounded-xl bg-gray-100"></div>
            {/if}
            <p class="text-sm font-medium text-gray-600">{label}</p>
          </div>
        {/snippet}

        {@render preview(thumbnail?.url, "지금 썸네일")}
        <IconArrowForward class="mb-7 shrink-0 text-xl text-gray-500" />
        {@render preview(newThumbnailUrl, "새 썸네일")}
      </div>
    </div>
    <BottomDiv>
      <Button onclick={onConfirmClick} class="w-full">설정하기</Button>
    </BottomDiv>
  </FullscreenDiv>
</BottomSheet>
