<script lang="ts">
  import { goto } from "$app/navigation";
  import { getActiveTransferCount, hasTransfers } from "#lib/features/transfer/index.ts";
  import { IconButton, TopBar, afterPress } from "#lib/ui/index.ts";

  import IconPerson from "~icons/material-symbols/person-rounded";
  import IconUpload from "~icons/material-symbols/upload-rounded";

  interface Props {
    title: string;
  }

  let { title }: Props = $props();

  let transferCount = $derived(getActiveTransferCount());
</script>

<TopBar {title} hasLargeTitle showBackButton={false}>
  {#if hasTransfers()}
    <button
      onclick={afterPress(() => goto("/transfers"))}
      aria-label={transferCount > 0 ? `전송 ${transferCount}개 진행 중` : "전송"}
      class="flex h-11 items-center gap-x-1 rounded-full pr-1 pl-3 text-sm font-semibold transition active:scale-95 active:bg-content/8"
    >
      <IconUpload class="text-xl" />
      {#if transferCount > 0}
        {transferCount}
      {/if}
    </button>
  {/if}
  <IconButton icon={IconPerson} label="내 정보" onclick={() => goto("/profile")} />
</TopBar>
