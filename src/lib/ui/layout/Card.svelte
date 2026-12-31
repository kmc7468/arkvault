<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";

  interface Props {
    action?: Snippet;
    children: Snippet;
    class?: ClassValue;
    title?: string;
  }

  let { action, children, class: className, title }: Props = $props();
</script>

<section class={["mx-3 overflow-hidden rounded-3xl bg-card pt-1 pb-2", className]}>
  {#if title}
    <div class="flex h-12 items-center justify-between pt-1 pr-0.5 pl-4">
      <h2 class="truncate text-lg font-semibold">{title}</h2>
      {@render action?.()}
    </div>
  {/if}
  {@render children()}
</section>
