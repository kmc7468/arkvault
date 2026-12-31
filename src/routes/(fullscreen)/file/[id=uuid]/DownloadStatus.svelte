<script lang="ts">
  import { isFileDownloading, type FileDownloadState } from "#lib/client/transfer/index.ts";
  import { formatTransferProgress } from "#lib/features/transfer/index.ts";

  interface Props {
    state: FileDownloadState;
  }

  let { state }: Props = $props();
</script>

{#if isFileDownloading(state.status)}
  <div class="w-full rounded-xl bg-sunken p-3">
    <p class="font-medium">다운로드하는 중</p>
    <p class="text-xs">
      {formatTransferProgress(state)}
    </p>
  </div>
{/if}
