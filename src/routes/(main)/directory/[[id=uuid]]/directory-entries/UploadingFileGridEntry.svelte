<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { UploadStatusText } from "#lib/features/transfer/components/index.ts";

  import IconDraft from "~icons/material-symbols/draft";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();
</script>

<div class="min-w-0 text-gray-800">
  <div class="flex aspect-square items-center justify-center rounded-lg bg-gray-100 text-4xl">
    <IconDraft class="text-gray-600" />
  </div>
  <p title={state.name} class="truncate pt-2 text-xs font-medium">
    {state.name}
  </p>
  <p class="truncate text-xs">
    <UploadStatusText {state} />
  </p>
</div>
