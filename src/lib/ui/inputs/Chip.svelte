<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { afterPress } from "../press.ts";

  import IconClose from "~icons/material-symbols/close-rounded";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    onclick?: () => void;
    onRemoveClick?: () => void;
    outlined?: boolean;
    removable?: boolean;
    selected?: boolean;
  }

  let {
    children,
    class: className,
    onclick = () => (selected = !selected),
    onRemoveClick,
    outlined = false,
    removable = false,
    selected = $bindable(false),
  }: Props = $props();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
  onclick={afterPress(onclick)}
  aria-pressed={selected}
  class={[
    "inline-flex h-10 max-w-full cursor-pointer items-center gap-x-1.5 rounded-full border px-4 text-sm font-medium transition active:scale-95",
    selected
      ? "border-accent bg-accent text-on-accent"
      : ["border-outline bg-surface active:bg-fill", outlined && "border-dashed"],
    className,
  ]}
>
  <span class="truncate">
    {@render children()}
  </span>
  {#if removable}
    <button
      onclick={(e) => {
        e.stopPropagation();
        afterPress(onRemoveClick)?.();
      }}
      class="-mr-4 -ml-1.5 flex h-full shrink-0 items-center pr-3 pl-1.5 text-lg"
    >
      <IconClose />
    </button>
  {/if}
</div>
