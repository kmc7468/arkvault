<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import { getFileThumbnail } from "#lib/client/cache/index.ts";
  import { afterPress } from "#lib/ui/index.ts";
  import type { SummarizedFileInfo } from "../types.ts";
  import { getFileIcon } from "./file-icon.ts";
  import ThumbnailBadges from "./ThumbnailBadges.svelte";

  interface Props {
    action?: {
      icon: Component<SvelteHTMLElements["svg"]>;
      label: string;
      onclick: () => void;
    };
    info: SummarizedFileInfo;
    onclick?: () => void;
  }

  let { action, info, onclick }: Props = $props();

  let thumbnail = $derived(getFileThumbnail(info));
  let FileIcon = $derived(getFileIcon(info.contentType));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div data-entry-container onclick={afterPress(onclick)} class="min-w-0 transition">
  <div class="relative aspect-square overflow-hidden rounded-lg bg-fill">
    {#if thumbnail?.url}
      <img
        src={thumbnail.url}
        alt={info.name}
        class="size-full object-cover"
        data-thumbnail={info.id}
      />
    {:else}
      <div class="flex size-full items-center justify-center text-4xl text-muted">
        <FileIcon />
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
        aria-label={action.label}
        onclick={(e) => {
          e.stopPropagation();
          afterPress(action.onclick)?.();
        }}
        class="shrink-0 rounded-full p-1 text-xl text-muted active:bg-fill"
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
