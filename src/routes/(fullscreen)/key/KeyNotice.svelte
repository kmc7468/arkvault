<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { IconTile } from "#lib/ui/index.ts";

  interface Props {
    description: string;
    icon: Component<SvelteHTMLElements["svg"]>;
    title: string;
  }

  let { description, icon, title }: Props = $props();
</script>

<div class="flex gap-x-3.5">
  <IconTile {icon} />
  <div class="min-w-0 space-y-0.5">
    <p class="font-semibold wrap-anywhere">{title}</p>
    <p class="text-sm text-muted">{description}</p>
  </div>
</div>
