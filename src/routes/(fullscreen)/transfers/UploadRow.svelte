<script lang="ts">
  import type { FileUploadState } from "#lib/client/transfer/index.ts";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { getUploadStatusText } from "#lib/features/transfer/index.ts";
  import FailedRow from "./FailedRow.svelte";
  import FileRow from "./FileRow.svelte";

  interface Props {
    state: FileUploadState;
  }

  let { state }: Props = $props();
</script>

{#if state.status === "error"}
  <FailedRow name={state.name} description="파일 탭에서 다시 업로드해 주세요" />
{:else if state.fileId}
  <FileRow id={state.fileId} name={state.name} subtext={getUploadStatusText(state)} />
{:else}
  <DirectoryEntryLabel
    type="file"
    name={state.name}
    contentType={state.contentType}
    thumbnail={state.thumbnailUrl}
    progress={state.status === "uploading" ? (state.progress ?? 0) : undefined}
    subtext={getUploadStatusText(state)}
  />
{/if}
