<script lang="ts">
  import type { FileDownloadState } from "#lib/client/transfer/index.ts";
  import type { FileCachingState } from "#lib/features/filesystem/index.ts";
  import { TransferProgress } from "#lib/features/transfer/components/index.ts";

  import IconPending from "~icons/material-symbols/pending";
  import IconCloudDownload from "~icons/material-symbols/cloud-download";
  import IconCheckCircle from "~icons/material-symbols/check-circle";
  import IconError from "~icons/material-symbols/error";

  interface Props {
    name: string;
    state: FileDownloadState | FileCachingState;
    type: "download" | "cache";
  }

  let { name, state, type }: Props = $props();
</script>

<div class="flex h-14 items-center gap-x-4 p-2">
  <div class="shrink-0 text-lg text-gray-600">
    {#if state.status === "queued"}
      <IconPending />
    {:else if state.status === "downloading"}
      <IconCloudDownload />
    {:else if state.status === "completed"}
      <IconCheckCircle class="text-green-500" />
    {:else if state.status === "error"}
      <IconError class="text-red-500" />
    {/if}
  </div>
  <div class="grow overflow-hidden">
    <p title={name} class="truncate font-medium">
      {name}
    </p>
    <p class="text-xs text-gray-800">
      {#if state.status === "queued"}
        대기 중
      {:else if state.status === "downloading"}
        <TransferProgress progress={state.progress} rate={state.rate} />
      {:else if state.status === "completed"}
        다운로드 완료
      {:else if state.status === "error"}
        {type === "cache" ? "캐시 실패" : "다운로드 실패"}
      {/if}
    </p>
  </div>
</div>
