<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { afterPress } from "../press.ts";

  import IconChevronForward from "~icons/material-symbols/chevron-forward-rounded";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    onclick?: () => void;
    showChevron?: boolean;
  }

  let { children, class: className, onclick, showChevron = true }: Props = $props();
</script>

<button onclick={afterPress(onclick)} class={["w-full active:bg-fill", className]}>
  <div class="flex min-h-16 items-center gap-x-4 px-4 transition active:scale-95">
    <div class="min-w-0 grow">
      {@render children()}
    </div>
    {#if showChevron}
      <IconChevronForward class="shrink-0 text-2xl text-muted" />
    {/if}
  </div>
</button>
