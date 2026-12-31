<script lang="ts">
  import type { FileDownloadState } from "#lib/client/transfer/index.ts";
  import { useLoadedFile, type FileCachingState } from "#lib/features/filesystem/index.ts";
  import { formatTransferProgress } from "#lib/features/transfer/index.ts";
  import FailedRow from "./FailedRow.svelte";
  import FileRow from "./FileRow.svelte";

  interface Props {
    state: FileDownloadState | FileCachingState;
  }

  let { state }: Props = $props();

  const file = useLoadedFile(() => state.id);
</script>

{#if state.status === "error"}
  <FailedRow name={file.current?.name} description="다시 시도해 주세요" />
{:else if state.status === "downloading"}
  <FileRow id={state.id} progress={state.progress ?? 0} subtext={formatTransferProgress(state)} />
{:else}
  <FileRow id={state.id} subtext={state.status === "queued" ? "대기 중" : "다운로드 완료"} />
{/if}
