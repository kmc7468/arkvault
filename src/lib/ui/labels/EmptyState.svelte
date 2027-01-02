<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";

  interface Props {
    children?: Snippet;
    description?: string;
    icon: Component<SvelteHTMLElements["svg"]>;
    title: string;
  }

  let { children, description, icon: Icon, title }: Props = $props();
</script>

<!-- Centered in the area above the bottom bar and the floating button -->
<div
  class="flex grow flex-col items-center justify-center gap-y-2 px-8 pb-10.5 text-center break-keep"
>
  <div
    class="mb-2 flex size-24 items-center justify-center rounded-full bg-fill text-[2.75rem] text-muted"
  >
    <Icon />
  </div>
  <p class="text-lg font-semibold">{title}</p>
  {#if description}
    <p class="whitespace-pre-line text-muted">{description}</p>
  {/if}
  {@render children?.()}
</div>
