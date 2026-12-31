<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { getFileIcon } from "#lib/features/filesystem/components/index.ts";
  import { getUploadStatusText } from "#lib/features/transfer/index.ts";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();

  let FileIcon = $derived(getFileIcon(state.contentType));
</script>

<div class="min-w-0">
  <div
    class="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-fill text-4xl text-muted"
  >
    {#if state.thumbnailUrl}
      <img src={state.thumbnailUrl} alt={state.name} class="size-full object-cover" />
    {:else}
      <FileIcon />
    {/if}
  </div>
  <p title={state.name} class="truncate pt-2 text-xs font-medium">
    {state.name}
  </p>
  <p class="truncate text-xs text-muted">
    {getUploadStatusText(state)}
  </p>
</div>
