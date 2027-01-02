<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { afterPress } from "../press.ts";

  interface Props {
    icon: Component<SvelteHTMLElements["svg"]>;
    label: string;
    onclick?: () => void;
  }

  let { icon: Icon, label, onclick }: Props = $props();
</script>

<button
  onclick={afterPress(onclick)}
  aria-label={label}
  class="flex size-11 shrink-0 items-center justify-center rounded-full text-2xl transition active:scale-95 active:bg-content/8"
>
  <Icon />
</button>
