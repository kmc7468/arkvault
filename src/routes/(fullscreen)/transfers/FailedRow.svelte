<script lang="ts">
  import { IconLabel } from "#lib/ui/index.ts";

  import IconError from "~icons/material-symbols/error-outline-rounded";

  interface Props {
    description: string;
    name: string | undefined;
  }

  let { description, name }: Props = $props();
</script>

<IconLabel icon={IconError} iconColor="danger">
  {name}
  {#snippet subtext()}
    {description}
  {/snippet}
</IconLabel>
