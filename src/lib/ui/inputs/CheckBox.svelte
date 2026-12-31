<script lang="ts">
  import type { Snippet } from "svelte";

  import IconCheck from "~icons/material-symbols/check-rounded";

  interface Props {
    checked?: boolean;
    children: Snippet;
  }

  let { checked = $bindable(false), children }: Props = $props();
</script>

<label class="flex min-h-11 items-center gap-x-2">
  <input bind:checked type="checkbox" class="hidden" />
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
  {@render children()}
</label>
