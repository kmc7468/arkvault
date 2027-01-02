<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import { afterPress } from "../press.ts";

  interface Props {
    actionButtonClass?: ClassValue;
    actionButtonIcon?: Component<SvelteHTMLElements["svg"]>;
    actionButtonLabel?: string;
    children: Snippet;
    class?: ClassValue;
    onActionButtonClick?: () => void;
    onclick?: () => void;
  }

  let {
    actionButtonIcon: ActionButtonIcon,
    actionButtonClass: actionButtonClassName,
    actionButtonLabel,
    children,
    class: className,
    onActionButtonClick,
    onclick,
  }: Props = $props();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div data-entry-container onclick={afterPress(onclick)} class={className}>
  <div
    data-entry-content
    class={[
      "flex min-h-16 items-center gap-x-1 pl-4 transition",
      ActionButtonIcon ? "pr-1.5" : "pr-4",
    ]}
  >
    <div class="min-w-0 grow">
      {@render children()}
    </div>
    {#if ActionButtonIcon}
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
