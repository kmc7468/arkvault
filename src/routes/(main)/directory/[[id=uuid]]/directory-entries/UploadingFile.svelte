<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { getUploadStatusText } from "#lib/features/transfer/index.ts";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();
</script>

<DirectoryEntryLabel
  type="file"
  name={state.name}
  contentType={state.contentType}
  thumbnail={state.thumbnailUrl}
  progress={state.status === "uploading" ? (state.progress ?? 0) : undefined}
  subtext={getUploadStatusText(state)}
  class="min-h-16 pr-5 pl-4"
/>
