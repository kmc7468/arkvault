<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import { afterPress } from "../press.ts";

  import IconClose from "~icons/material-symbols/close-rounded";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    icon?: Component<SvelteHTMLElements["svg"]>;
    label?: string; // Of what it does, if it isn't a toggle
    onclick?: () => void;
    onRemoveClick?: () => void;
    outlined?: boolean;
    removable?: boolean;
    removeLabel?: string;
    selected?: boolean;
    trailingIcon?: Component<SvelteHTMLElements["svg"]>;
  }

  let {
    children,
    class: className,
    icon: Icon,
    label,
    onclick = () => (selected = !selected),
    onRemoveClick,
    outlined = false,
    removable = false,
    removeLabel = "빼기",
    selected = $bindable(false),
    trailingIcon: TrailingIcon,
  }: Props = $props();

  let classes: ClassValue = $derived([
    "inline-flex h-10 max-w-full cursor-pointer items-center gap-x-1.5 rounded-full border text-sm font-medium transition active:scale-95",
    Icon ? "pl-3" : "pl-4",
    TrailingIcon || removable ? "pr-3" : "pr-4",
    selected
      ? "border-accent bg-accent text-on-accent"
      : ["border-outline bg-surface active:bg-fill", outlined && "border-dashed"],
    className,
  ]);
</script>

{#snippet content()}
  {#if Icon}
    <Icon class="shrink-0 text-lg" />
  {/if}
  <span class="truncate">
    {@render children()}
  </span>
{/snippet}

{#if removable}
  <!-- Buttons can't be nested -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div onclick={afterPress(onclick)} aria-pressed={selected} class={classes}>
    {@render content()}
    <button
      onclick={(e) => {
        e.stopPropagation();
        afterPress(onRemoveClick)?.();
      }}
      aria-label={removeLabel}
      class="-mr-3 -ml-1.5 flex h-full shrink-0 items-center pr-3 pl-1.5 text-lg"
    >
      <IconClose />
    </button>
  </div>
{:else}
  <button
    onclick={afterPress(onclick)}
    aria-label={label}
    aria-pressed={label ? undefined : selected}
    class={classes}
  >
    {@render content()}
    {#if TrailingIcon}
      <TrailingIcon class="shrink-0 text-lg" />
    {/if}
  </button>
{/if}
