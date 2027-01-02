<script lang="ts">
  import IconCheck from "~icons/material-symbols/check-rounded";

  interface Props {
    checked: boolean | "mixed";
  }

  let { checked }: Props = $props();
</script>

<div
  class={[
    "flex size-6 shrink-0 items-center justify-center rounded-full border-2",
    checked ? "border-accent" : "border-muted",
    checked === true && "bg-accent text-on-accent",
  ]}
>
  {#if checked === "mixed"}
    <div class="h-0.5 w-2.5 rounded-full bg-accent"></div>
  {:else if checked}
    <IconCheck />
  {/if}
</div>
