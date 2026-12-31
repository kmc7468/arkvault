<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { IconEntryButton } from "#lib/ui/index.ts";

  interface Props {
    children: Snippet;
    icon: Component<SvelteHTMLElements["svg"]>;
    onclick: () => void;
  }

  let { children, icon, onclick }: Props = $props();
</script>

<IconEntryButton {icon} {onclick}>
  {@render children()}
</IconEntryButton>
