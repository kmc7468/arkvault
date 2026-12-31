<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    children: Snippet;
    description: string;
    title: string;
  }

  let { children, description, title }: Props = $props();
</script>

<div class="space-y-8 pt-18 pb-4 break-keep">
  <div class="space-y-2">
    <h1 class="text-2xl font-bold">{title}</h1>
    <p class="text-muted">{description}</p>
  </div>
  {@render children()}
</div>
