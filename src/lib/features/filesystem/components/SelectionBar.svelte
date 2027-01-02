<script lang="ts">
  import type { Component } from "svelte";
  import type { SvelteHTMLElements } from "svelte/elements";
  import type { Entry } from "#lib/features/filesystem/index.ts";
  import { AdaptiveDiv, afterPress } from "#lib/ui/index.ts";

  import IconFavorite from "~icons/material-symbols/favorite-rounded";
  import IconFavoriteBorder from "~icons/material-symbols/favorite-outline-rounded";
  import IconLabelOutline from "~icons/material-symbols/label-outline-rounded";
  import IconDownload from "~icons/material-symbols/download-rounded";
  import IconOfflinePin from "~icons/material-symbols/offline-pin-outline-rounded";
  import IconDelete from "~icons/material-symbols/delete-outline-rounded";

  interface Props {
    entries: Entry[];
    onCacheClick: () => void;
    onCategoryClick: () => void;
    onDeleteClick: () => void;
    onDownloadClick: () => void;
    onFavoriteClick: () => void;
  }

  let {
    entries,
    onCacheClick,
    onCategoryClick,
    onDeleteClick,
    onDownloadClick,
    onFavoriteClick,
  }: Props = $props();

  let isFavorite = $derived(entries.every(({ isFavorite }) => isFavorite));
  let hasDirectory = $derived(entries.some(({ type }) => type === "directory"));
</script>

{#snippet button(
  label: string,
  Icon: Component<SvelteHTMLElements["svg"]>,
  onclick: () => void,
  disabled = false,
)}
  <button
    onclick={afterPress(onclick)}
    {disabled}
    class="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-y-0.75 rounded-full text-xs/[1.2] font-medium transition active:scale-95 active:bg-content/8 disabled:opacity-40"
  >
    <Icon class={["text-2xl", Icon === IconFavorite && "text-favorite"]} />
    {label}
  </button>
{/snippet}

<!-- Replaces the bottom bar -->
<div class="pointer-events-none fixed inset-x-0 bottom-4 z-10" data-bottom="bar" data-selection-bar>
  <AdaptiveDiv class="px-3">
    <div
      role="toolbar"
      aria-label="선택한 항목"
      class="pointer-events-auto flex h-16.5 items-center rounded-full px-1.75 glass"
    >
      {@render button("즐겨찾기", isFavorite ? IconFavorite : IconFavoriteBorder, onFavoriteClick)}
      <!-- Only for files -->
      {@render button("카테고리", IconLabelOutline, onCategoryClick, hasDirectory)}
      {@render button("다운로드", IconDownload, onDownloadClick, hasDirectory)}
      {@render button("앱에 보관", IconOfflinePin, onCacheClick)}
      {@render button("삭제", IconDelete, onDeleteClick)}
    </div>
  </AdaptiveDiv>
</div>
