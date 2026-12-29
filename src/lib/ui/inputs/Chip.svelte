<script lang="ts">
  import type { Snippet } from "svelte";
  import type { ClassValue } from "svelte/elements";
  import { afterPress } from "../press.ts";

  import IconClose from "~icons/material-symbols/close";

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
  class={[
    "inline-flex max-w-full cursor-pointer items-center gap-x-1 rounded-lg px-3 py-1.5 text-sm font-medium transition active:scale-95",
    selected
      ? "bg-primary-500 text-white active:bg-primary-400"
      : outlined
        ? "text-gray-700 outline -outline-offset-1 outline-gray-400 outline-dashed active:bg-gray-100"
        : "bg-gray-100 text-gray-700 active:bg-gray-200",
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
      class="-my-1.5 -mr-3 -ml-1 shrink-0 py-1.5 pr-3 pl-1"
    >
      <IconClose />
    </button>
  {/if}
</div>
