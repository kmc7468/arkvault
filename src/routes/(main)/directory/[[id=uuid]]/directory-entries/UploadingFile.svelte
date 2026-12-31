<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { getUploadStatusText } from "#lib/features/transfer/index.ts";
  import { IconLabel } from "#lib/ui/index.ts";

  import IconDescription from "~icons/material-symbols/description-rounded";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();
</script>

<IconLabel
  icon={IconDescription}
  progress={state.status === "uploading" ? (state.progress ?? 0) : undefined}
  class="min-h-16 px-4"
>
  {state.name}
  {#snippet subtext()}
    {getUploadStatusText(state)}
  {/snippet}
</IconLabel>
