<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { afterPress } from "#lib/ui/index.ts";
  import type { SummarizedFileInfo } from "../types.ts";
  import ThumbnailBadges from "./ThumbnailBadges.svelte";

  import IconDraft from "~icons/material-symbols/draft";

  interface Props {
    action?: {
      icon: Component<SvelteHTMLElements["svg"]>;
      onclick: () => void;
    };
    info: SummarizedFileInfo;
    onclick?: () => void;
  }

  let { action, info, onclick }: Props = $props();

  let thumbnail = $derived(getFileThumbnail(info));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div data-entry-container onclick={afterPress(onclick)} class="min-w-0 transition">
  <div class="relative aspect-square overflow-hidden rounded-lg bg-gray-100">
    {#if thumbnail?.url}
      <img
        src={thumbnail.url}
        alt={info.name}
        class="size-full object-cover"
        data-thumbnail={info.id}
      />
    {:else}
      <div class="flex size-full items-center justify-center text-4xl">
        <IconDraft class="text-blue-400" />
      </div>
    {/if}
    <ThumbnailBadges {info} />
  </div>
  <div class="flex items-start pt-1">
    <p class="line-clamp-2 grow pt-1 text-xs font-medium break-all">{info.name}</p>
    {#if action}
      {@const ActionIcon = action.icon}
      <button
        data-action-button
        onclick={(e) => {
          e.stopPropagation();
          afterPress(action.onclick)?.();
        }}
        class="shrink-0 rounded-full p-1 text-lg active:bg-gray-100"
      >
        <ActionIcon />
      </button>
    {/if}
  </div>
</div>

<style lang="postcss">
  @reference "../../../../app.css";

  [data-entry-container]:active:not(:has([data-action-button]:active)) {
    @apply scale-95 brightness-90;
  }
</style>
