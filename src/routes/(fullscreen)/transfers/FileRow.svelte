<script lang="ts">
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import type { FileDownloadState } from "#lib/client/transfer/index.ts";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { useLoadedFile, type FileCachingState } from "#lib/features/filesystem/index.ts";
  import { formatTransferProgress } from "#lib/features/transfer/index.ts";
  import FailedRow from "./FailedRow.svelte";

  interface Props {
    state: FileDownloadState | FileCachingState;
  }

  let { state }: Props = $props();

  const file = useLoadedFile(() => state.id);
  let info = $derived(file.current);

  const statusTexts = {
    queued: "대기 중",
    completed: "다운로드 완료",
  } satisfies Record<Exclude<typeof state.status, "downloading" | "error">, string>;
</script>

{#if state.status === "error"}
  <FailedRow name={info?.name} description="다시 시도해 주세요" />
{:else}
  <DirectoryEntryLabel
    type="file"
    name={info?.name ?? ""}
    contentType={info?.contentType}
    thumbnail={info?.exists ? getFileThumbnail(info)?.url : undefined}
    progress={state.status === "downloading" ? (state.progress ?? 0) : undefined}
    subtext={state.status === "downloading"
      ? formatTransferProgress(state)
      : statusTexts[state.status]}
  />
{/if}
