<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { afterPress } from "../press.ts";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    color?: "primary" | "gray" | "dark";
    onclick?: () => void;
  }

  let { children, class: className, color = "primary", onclick }: Props = $props();

  let bgColor = $derived(
    {
      primary: "bg-primary-600 active:bg-primary-500",
      gray: "bg-gray-300 active:bg-gray-400",
      dark: "bg-gray-800 active:bg-gray-700",
    }[color],
  );
  let textColor = $derived(
    {
      primary: "text-white",
      gray: "text-gray-800",
      dark: "text-white",
    }[color],
  );
</script>

<button
  onclick={afterPress(onclick)}
  class={[
    "h-12 min-w-fit rounded-xl p-3 font-medium transition active:scale-95",
    bgColor,
    textColor,
    className,
  ]}
>
  {@render children()}
</button>
