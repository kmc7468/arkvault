<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    action?: Snippet;
    description: Snippet;
    title: string;
  }

  let { action, description, title }: Props = $props();
</script>

<div class="flex w-full items-center justify-between gap-x-2 rounded-3xl bg-gray-800 px-5 py-3">
  <div class="break-keep">
    <p class="font-medium">{title}</p>
    <p class="text-xs text-gray-400">
      {@render description()}
    </p>
  </div>
  {#if action}
    <div class="shrink-0">
      {@render action()}
    </div>
  {/if}
</div>
