<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import IconLabel from "../labels/IconLabel.svelte";
  import EntryButton from "./EntryButton.svelte";

  interface Props {
    children: Snippet;
    icon: Component<SvelteHTMLElements["svg"]>;
    onclick?: () => void;
    showChevron?: boolean;
    subtext?: Snippet;
  }

  let { children, icon, onclick, showChevron, subtext }: Props = $props();
</script>

<EntryButton {onclick} {showChevron}>
  <IconLabel {icon} {subtext}>
    {@render children()}
  </IconLabel>
</EntryButton>
