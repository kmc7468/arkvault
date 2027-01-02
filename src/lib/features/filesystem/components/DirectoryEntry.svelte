<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { ActionEntryButton } from "#lib/ui/index.ts";

  interface Props {
    action?: {
      icon: Component<SvelteHTMLElements["svg"]>;
      label: string;
      onclick: () => void;
    };
    info: { name: string; isFavorite?: boolean };
    isSelected?: boolean;
    onclick?: () => void;
    onLongPress?: () => void;
    showFavorite?: boolean;
  }

  let { action, info, isSelected, onclick, onLongPress, showFavorite = true }: Props = $props();
</script>

<ActionEntryButton
  {isSelected}
  {onclick}
  {onLongPress}
  actionButtonIcon={action?.icon}
  actionButtonLabel={action?.label}
  onActionButtonClick={action?.onclick}
>
  <DirectoryEntryLabel
    type="directory"
    name={info.name}
    isFavorite={showFavorite && info.isFavorite}
  />
</ActionEntryButton>
