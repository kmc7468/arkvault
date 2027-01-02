<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { getUploadStatusText } from "#lib/features/transfer/index.ts";
  import FileGridTile from "./FileGridTile.svelte";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();
</script>

<div title={state.name} class="min-w-0">
  <FileGridTile
    contentType={state.contentType}
    name={state.name}
    thumbnail={state.thumbnailUrl}
    subtext={getUploadStatusText(state)}
  />
</div>
