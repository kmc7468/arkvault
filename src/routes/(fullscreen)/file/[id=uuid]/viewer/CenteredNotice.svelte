<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    action?: Snippet;
    description?: Snippet;
    title: string;
  }

  let { action, description, title }: Props = $props();
</script>

<!-- There may be a thumbnail behind -->
<div
  class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/70 px-8"
  data-viewer-fading
>
  <div class="space-y-4 text-center text-balance break-keep" data-viewer-moving>
    <div class="space-y-1">
      <p class="font-medium">{title}</p>
      {#if description}
        <p class="text-sm text-gray-400">
          {@render description()}
        </p>
      {/if}
    </div>
    {#if action}
      <div class="pointer-events-auto inline-block">
        {@render action()}
      </div>
    {/if}
  </div>
</div>
