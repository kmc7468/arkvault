<script lang="ts">
  import type { Component, Snippet } from "svelte";
  import type { ClassValue, SvelteHTMLElements } from "svelte/elements";
  import IconTile from "./IconTile.svelte";

  interface Props {
    children: Snippet;
    class?: ClassValue;
    icon?: Component<SvelteHTMLElements["svg"]>;
    iconColor?: "neutral" | "accent" | "danger";
    iconSnippet?: Snippet;
    subtext?: Snippet;
  }

  let { children, class: className, icon, iconColor, iconSnippet, subtext }: Props = $props();
</script>

<div class={["flex min-w-0 items-center gap-x-3.5", className]}>
  {#if iconSnippet}
    {@render iconSnippet()}
  {:else if icon}
    <IconTile {icon} color={iconColor} />
  {/if}
  <div class="flex min-w-0 grow flex-col text-left">
    <p class="truncate font-medium">
      {@render children()}
    </p>
    {#if subtext}
      <p class="truncate text-sm text-muted">
        {@render subtext()}
      </p>
    {/if}
  </div>
</div>
