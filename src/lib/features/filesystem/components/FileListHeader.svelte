<script lang="ts">
  import { getFileSortBy, setFileSortBy } from "#lib/features/filesystem/index.ts";
  import { SelectBottomSheet, afterPress } from "#lib/ui/index.ts";
  import { SortBy } from "#lib/utils/index.ts";
  import FileViewModeButton from "./FileViewModeButton.svelte";

  import IconKeyboardArrowDown from "~icons/material-symbols/keyboard-arrow-down-rounded";

  interface Props {
    showViewMode: boolean;
    text: string;
  }

  let { showViewMode, text }: Props = $props();

  const SORT_OPTIONS = [
    { label: "이름순", value: SortBy.NAME_ASC },
    { label: "이름 역순", value: SortBy.NAME_DESC },
    { label: "최신순", value: SortBy.DATE_DESC },
    { label: "오래된 순", value: SortBy.DATE_ASC },
  ];

  let isSortOpen = $state(false);
  let sortBy = $derived(getFileSortBy());
</script>

<div class="flex h-11 items-center pr-1.5 pl-4 text-sm">
  <p class="grow text-muted">{text}</p>
  <button
    onclick={afterPress(() => (isSortOpen = true))}
    class="flex h-full items-center gap-x-1 rounded-full px-1.5 font-medium transition active:scale-95 active:bg-fill"
  >
    {SORT_OPTIONS.find(({ value }) => value === sortBy)!.label}
    <IconKeyboardArrowDown class="text-xl" />
  </button>
  {#if showViewMode}
    <FileViewModeButton />
  {/if}
</div>

<SelectBottomSheet
  bind:isOpen={isSortOpen}
  title="정렬"
  options={SORT_OPTIONS}
  value={sortBy}
  onSelect={setFileSortBy}
/>
