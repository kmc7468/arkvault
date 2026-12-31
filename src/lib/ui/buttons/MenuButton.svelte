<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import { afterPress } from "../press.ts";

  interface Props {
    children: Snippet;
    color?: "default" | "danger";
    icon: Component<SvelteHTMLElements["svg"]>;
    iconClass?: ClassValue;
    onclick?: () => void;
  }

  let {
    children,
    color = "default",
    icon: Icon,
    iconClass: iconClassName,
    onclick,
  }: Props = $props();
</script>

<!-- The icon is aligned with those of entries -->
<button
  onclick={afterPress(onclick)}
  class={[
    "flex h-13 w-full items-center gap-x-6 pr-4 pl-6.5 text-left font-medium active:bg-fill",
    color === "danger" && "text-danger",
  ]}
>
  <Icon
    class={[
      "shrink-0 text-2xl",
      color === "default" && !iconClassName && "text-muted",
      iconClassName,
    ]}
  />
  <span class="grow truncate">
    {@render children()}
  </span>
</button>
