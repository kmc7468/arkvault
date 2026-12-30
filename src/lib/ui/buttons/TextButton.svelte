<script lang="ts">
  import type { Snippet } from "svelte";
  import { afterPress } from "../press.ts";

  interface Props {
    children: Snippet;
    color?: "gray" | "white";
    onclick?: () => void;
  }

  let { children, color = "gray", onclick }: Props = $props();

  let colorClass = $derived(
    {
      gray: "text-gray-800 active:bg-gray-100",
      white: "text-white active:bg-white/20",
    }[color],
  );
</script>

<button
  onclick={afterPress(onclick)}
  class={["text-sm font-medium underline underline-offset-2 active:rounded-xl", colorClass]}
>
  <div class="h-full p-1 transition active:scale-95">
    {@render children()}
  </div>
</button>
