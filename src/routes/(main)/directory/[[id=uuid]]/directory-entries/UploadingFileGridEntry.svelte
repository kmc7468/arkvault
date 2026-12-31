<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { UploadStatusText } from "#lib/features/transfer/components/index.ts";

  import IconDescription from "~icons/material-symbols/description-rounded";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();
</script>

<div class="min-w-0">
  <div
    class="flex aspect-square items-center justify-center rounded-lg bg-fill text-4xl text-muted"
  >
    <IconDescription />
  </div>
  <p title={state.name} class="truncate pt-2 text-xs font-medium">
    {state.name}
  </p>
  <p class="truncate text-xs text-muted">
    <UploadStatusText {state} />
  </p>
</div>
