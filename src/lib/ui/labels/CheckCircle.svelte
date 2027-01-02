<script lang="ts">
  import IconCheck from "~icons/material-symbols/check-rounded";

  interface Props {
    checked: boolean;
  }

  let { checked }: Props = $props();
</script>

<div
  class={[
    "flex size-6 shrink-0 items-center justify-center rounded-full border-2",
    checked ? "border-accent bg-accent text-on-accent" : "border-muted",
  ]}
>
  {#if checked}
    <IconCheck />
  {/if}
</div>
