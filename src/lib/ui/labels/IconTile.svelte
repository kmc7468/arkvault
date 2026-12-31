<script lang="ts">
  import type { Component } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";

  interface Props {
    class?: ClassValue;
    color?: "neutral" | "accent" | "danger";
    icon: Component<SvelteHTMLElements["svg"]>;
  }

  let { class: className, color = "neutral", icon: Icon }: Props = $props();

  let colorClass = $derived(
    {
      neutral: "bg-fill text-muted",
      accent: "bg-accent-soft text-accent",
      danger: "bg-danger-soft text-danger",
    }[color],
  );
</script>

<div
  class={[
    "flex shrink-0 items-center justify-center rounded-lg",
    colorClass,
    className ?? "size-11 text-2xl",
  ]}
>
  <Icon />
</div>
