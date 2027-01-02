<script lang="ts">
  import type { Component } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import AdaptiveDiv from "../layout/AdaptiveDiv.svelte";
  import { afterPress } from "../press.ts";

  interface Props {
    class: ClassValue;
    icon: Component<SvelteHTMLElements["svg"]>;
    label: string;
    onclick?: () => void;
  }

  let { class: className, icon: Icon, label, onclick }: Props = $props();
</script>

<div class="pointer-events-none fixed inset-0">
  <AdaptiveDiv class="relative h-full">
    <button
      onclick={afterPress(onclick)}
      aria-label={label}
      class={[
        "pointer-events-auto absolute flex size-15 items-center justify-center rounded-full bg-accent text-[1.75rem] text-on-accent shadow-[0_8px_24px_rgb(8_30_28/0.28)] transition active:scale-95 active:brightness-90",
        className,
      ]}
    >
      <Icon />
    </button>
  </AdaptiveDiv>
</div>
