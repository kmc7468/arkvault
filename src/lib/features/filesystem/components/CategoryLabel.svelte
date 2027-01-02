<script lang="ts">
  import type { ClassValue } from "svelte/elements";
  import { IconLabel } from "#lib/ui/index.ts";

  import IconLabelRounded from "~icons/material-symbols/label-rounded";

  interface Props {
    class?: ClassValue;
    name: string;
  }

  let { class: className, name }: Props = $props();
</script>

<IconLabel icon={IconLabelRounded} iconColor="accent" class={className}>
  {name}
</IconLabel>
