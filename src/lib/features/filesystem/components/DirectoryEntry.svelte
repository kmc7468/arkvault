<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { DirectoryEntryLabel } from "#lib/features/filesystem/components/index.ts";
  import { ActionEntryButton } from "#lib/ui/index.ts";

  interface Props {
    action?: {
      icon: Component<SvelteHTMLElements["svg"]>;
      onclick: () => void;
    };
    info: { name: string; isFavorite?: boolean };
    onclick?: () => void;
  }

  let { action, info, onclick }: Props = $props();
</script>

<ActionEntryButton
  class="h-14"
  {onclick}
  actionButtonIcon={action?.icon}
  onActionButtonClick={action?.onclick}
>
  <DirectoryEntryLabel type="directory" name={info.name} isFavorite={info.isFavorite} />
</ActionEntryButton>
