<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { afterPress } from "../press.ts";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    color?: "primary" | "gray" | "danger" | "dark";
    onclick?: () => void;
  }

  let { children, class: className, color = "primary", onclick }: Props = $props();

  let colorClass = $derived(
    {
      primary: "bg-accent text-on-accent",
      gray: "bg-fill text-content",
      danger: "bg-danger text-on-danger",
      dark: "bg-gray-800 text-white",
    }[color],
  );
</script>

<button
  onclick={afterPress(onclick)}
  class={[
    "h-13 min-w-fit rounded-full px-5 font-semibold transition active:scale-95 active:brightness-90",
    colorClass,
    className,
  ]}
>
  {@render children()}
</button>
