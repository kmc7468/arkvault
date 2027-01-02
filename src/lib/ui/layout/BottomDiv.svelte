<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";

  interface Props {
    children: Snippet;
    class?: ClassValue;
  }

  let { children, class: className }: Props = $props();
</script>

<div data-bottom="bar" class={["sticky bottom-0 bg-(--backdrop) pb-4", className]}>
  {@render children()}
</div>
