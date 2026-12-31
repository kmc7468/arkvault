<script lang="ts">
  import type { LiveFileUploadState } from "#lib/client/transfer/index.ts";
  import { UploadStatusText } from "#lib/features/transfer/components/index.ts";
  import { IconLabel } from "#lib/ui/index.ts";

  import IconDescription from "~icons/material-symbols/description-rounded";

  interface Props {
    state: LiveFileUploadState;
  }

  let { state }: Props = $props();
</script>

<IconLabel icon={IconDescription} class="min-h-16 px-4">
  {state.name}
  {#snippet subtext()}
    <UploadStatusText {state} />
  {/snippet}
</IconLabel>
