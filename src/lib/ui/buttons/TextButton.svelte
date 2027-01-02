<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import { afterPress } from "../press.ts";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    color?: "primary" | "neutral" | "danger" | "white";
    icon?: Component<SvelteHTMLElements["svg"]>;
    onclick?: () => void;
    size?: "sm" | "md";
  }

  let {
    children,
    class: className,
    color = "primary",
    icon: Icon,
    onclick,
    size = "md",
  }: Props = $props();

  let colorClass = $derived(
    {
      primary: "text-accent active:bg-fill",
      neutral: "text-content active:bg-content/8",
      danger: "text-danger active:bg-fill",
      white: "text-white active:bg-white/20",
    }[color],
  );
  let sizeClass = $derived(
    {
      sm: "h-11 gap-x-1 px-3.5 text-sm",
      md: "h-13 gap-x-2 px-5",
    }[size],
  );
</script>

<button
  onclick={afterPress(onclick)}
  class={[
    "flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap transition active:scale-95",
    colorClass,
    sizeClass,
    className,
  ]}
>
  {#if Icon}
    <Icon class="shrink-0 text-xl" />
  {/if}
  {@render children()}
</button>
