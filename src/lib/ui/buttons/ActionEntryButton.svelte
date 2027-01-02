<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import { longPress } from "../gestures/long-press.ts";
  import CheckCircle from "../labels/CheckCircle.svelte";
  import { afterPress } from "../press.ts";

  interface Props {
    actionButtonClass?: ClassValue;
    actionButtonIcon?: Component<SvelteHTMLElements["svg"]>;
    actionButtonLabel?: string;
    children: Snippet;
    class?: ClassValue;
    isSelected?: boolean; // Only while entries are being selected
    onActionButtonClick?: () => void;
    onclick?: () => void;
    onLongPress?: () => void;
  }

  let {
    actionButtonIcon: ActionButtonIcon,
    actionButtonClass: actionButtonClassName,
    actionButtonLabel,
    children,
    class: className,
    isSelected,
    onActionButtonClick,
    onclick,
    onLongPress,
  }: Props = $props();

  let hasActionButton = $derived(!!ActionButtonIcon && isSelected === undefined);
</script>

<div
  data-entry-container
  {@attach longPress(() => onLongPress)}
  onclick={afterPress(onclick)}
  role={isSelected !== undefined ? "checkbox" : undefined}
  aria-checked={isSelected}
  class={[onLongPress && "select-none", className]}
>
  <div
    data-entry-content
    class={[
      "flex min-h-16 items-center gap-x-1 pl-4 transition",
      hasActionButton ? "pr-1.5" : "pr-4",
    ]}
  >
    {#if isSelected !== undefined}
      <div class="pr-2.5">
        <CheckCircle checked={isSelected} />
      </div>
    {/if}
    <div class="min-w-0 grow">
      {@render children()}
    </div>
    {#if ActionButtonIcon && hasActionButton}
      <button
        data-action-button
        aria-label={actionButtonLabel}
        onclick={(e) => {
          e.stopPropagation();
          afterPress(onActionButtonClick)?.();
        }}
        class={[
          "flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-muted active:bg-fill",
          actionButtonClassName,
        ]}
      >
        <ActionButtonIcon />
      </button>
    {/if}
  </div>
</div>

<style lang="postcss">
  @reference "../../../app.css";

  [data-entry-container]:active:not(:has([data-action-button]:active)) {
    @apply bg-fill;
  }
  [data-entry-content]:active:not(:has([data-action-button]:active)) {
    @apply scale-95;
  }
</style>
